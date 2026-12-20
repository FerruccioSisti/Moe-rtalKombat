// Deterministic fixed-step (60 Hz) match simulation.
// The server runs this for online games; the browser runs it for local and practice.
import { ROSTER } from '../fighters';
import type { SpecialConfig } from '../fighters/types';
import {
  FLOOR_Y, WALL_L, WALL_R, GRAVITY, MAX_HP, ROUND_SECONDS, ROUNDS_TO_WIN, TICK_RATE,
  INTRO_FRAMES, ROUND_END_FRAMES, FINISH_FRAMES, MOETALITY_FRAMES, MATCH_END_FRAMES,
  CHIP_DAMAGE, INPUT_BUFFER_FRAMES, IN, heldOf, pressedOf,
} from '../constants';
import { MOVES, HURT_W, STAND_H, CROUCH_H, LYING_H, type HitBox, type MoveData } from './moves';
import type { FighterState, MatchState, Projectile, FState, GameEvent } from './types';

export interface ActiveAttack {
  box: HitBox;
  dmg: number;
  hitstun: number;
  blockstun: number;
  kb: number;
  launch?: number;
  knockdown?: boolean;
  unblockable?: boolean;
  hitstop: number;
  big?: boolean;
  ouch?: boolean;
  grabSlam?: boolean;
  kick?: boolean;   // kick-style hit (audio)
  crit?: boolean;   // counter hit / combo ender (audio + sparks)
}

type Ctl = 'none' | 'full' | 'finish';

const ACTIONABLE: FState[] = ['idle', 'walk', 'crouch', 'block'];
const GRABBABLE: FState[] = ['idle', 'walk', 'crouch', 'block', 'attack', 'taunt', 'hitstun', 'blockstun', 'special'];

// Per-fighter scratch data that doesn't need to be networked.
const atkOf = new WeakMap<FighterState, ActiveAttack | null>();

// ---------------------------------------------------------------- creation

function newFighter(idx: 0 | 1, fid: number): FighterState & { spFid: number; juggle: number } {
  const hp = Math.round(MAX_HP * ROSTER[fid].stats.health);
  return {
    idx, fid, x: 0, y: FLOOR_Y, vx: 0, vy: 0, facing: idx === 0 ? 1 : -1,
    hp, maxHp: hp, state: 'idle', t: 0, move: '', moveHit: false, chain: 0, stun: 0, crouching: false,
    airAttack: false, cooldown: 0, frozen: 0, invisible: 0, buff: 0, buffMult: 1, invuln: 0,
    stolen: -1, specialLock: 0, sp: 0, sp2: 0, combo: 0, held: 0, buf: 0, bufT: 0, hitFlash: 0, wins: 0,
    spFid: fid, juggle: 0,
  };
}

export function createMatch(p1: number, p2: number): MatchState {
  const s: MatchState = {
    tick: 0, phase: 'intro', phaseT: 0, round: 1, timer: ROUND_SECONDS * TICK_RATE,
    fighters: [newFighter(0, p1), newFighter(1, p2)],
    names: [ROSTER[p1].name, ROSTER[p2].name],
    projs: [], nextId: 1, hitstop: 0, events: [], roundWinner: -1, matchWinner: -1,
    moetality: false, over: false, rng: 1, slowmo: 0, perfect: false,
  };
  startRound(s);
  return s;
}

function startRound(s: MatchState) {
  s.fighters.forEach((f, i) => {
    const keep = { idx: f.idx, fid: f.fid, wins: f.wins, maxHp: f.maxHp };
    Object.assign(f, newFighter(f.idx, f.fid), keep);
    f.hp = f.maxHp;
    f.x = i === 0 ? 440 : 840;
  });
  s.projs = [];
  s.phase = 'intro';
  s.phaseT = 0;
  s.timer = ROUND_SECONDS * TICK_RATE;
  s.roundWinner = -1;
  s.hitstop = 0;
  s.slowmo = 0;
  s.perfect = false;
}

// ---------------------------------------------------------------- helpers

const ext = (f: FighterState) => f as FighterState & { spFid: number; juggle: number };
const emit = (s: MatchState, e: GameEvent) => { s.events.push(e); };
const grounded = (f: FighterState) => f.y >= FLOOR_Y - 0.01;
const other = (s: MatchState, f: FighterState) => s.fighters[1 - f.idx];
export const specialOf = (f: FighterState): SpecialConfig => ROSTER[ext(f).spFid ?? f.fid].special;

function setState(f: FighterState, st: FState) {
  f.state = st;
  f.t = 0;
  if (st !== 'attack') f.move = '';
}

function toIdle(s: MatchState, f: FighterState) {
  setState(f, 'idle');
  f.crouching = false;
  f.vx = 0;
  f.sp = 0;
  f.sp2 = 0;
  other(s, f).combo = 0;
}

function consume(f: FighterState, bit: number): boolean {
  if (f.buf & bit) {
    f.buf &= ~bit;
    return true;
  }
  return false;
}

function powerOf(f: FighterState): number {
  const c = ROSTER[f.fid];
  let p = c.stats.power * (f.buff > 0 ? f.buffMult : 1);
  if (c.special.kind === 'rage' && f.hp < f.maxHp * 0.3) p *= 1.15; // passive rage
  return p;
}

function framesOf(f: FighterState, m: MoveData) {
  const a = ROSTER[f.fid].stats.attackSpeed;
  return { su: Math.max(2, Math.round(m.startup * a)), ac: m.active, re: Math.max(3, Math.round(m.recovery * a)) };
}

export function worldBox(f: FighterState, b: HitBox) {
  const x = f.facing === 1 ? f.x + b.x : f.x - b.x - b.w;
  return { x, y: f.y + b.y, w: b.w, h: b.h };
}

export function hurtbox(f: FighterState) {
  let h = STAND_H;
  if (f.state === 'knockdown' || f.state === 'ko') h = LYING_H;
  else if ((f.crouching && (f.state === 'crouch' || f.state === 'block' || f.state === 'blockstun'))
    || (f.state === 'attack' && MOVES[f.move]?.crouch)
    || (f.state === 'special' && specialOf(f).kind === 'lowblow' && f.t > 6)) h = CROUCH_H;
  else if (f.state === 'jump') h = 165;
  return { x: f.x - HURT_W / 2, y: f.y - h, w: HURT_W, h };
}

const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function canBlock(f: FighterState) {
  return (f.held & IN.BLOCK) !== 0 && grounded(f)
    && (ACTIVE_BLOCK_STATES as string[]).includes(f.state);
}
const ACTIVE_BLOCK_STATES: FState[] = ['idle', 'walk', 'crouch', 'block', 'blockstun'];

function isArmored(f: FighterState): boolean {
  if (f.state === 'special') {
    const sp = specialOf(f);
    return !!sp.armor && f.t < (sp.startup ?? 10) + (sp.duration ?? 20);
  }
  if (f.state === 'attack' && ROSTER[f.fid].stats.armor) {
    const m = MOVES[f.move];
    return !!m && f.t < framesOf(f, m).su + m.active;
  }
  return false;
}

function inCounterWindow(f: FighterState): boolean {
  if (f.state !== 'special' || f.sp !== 0) return false;
  const sp = specialOf(f);
  return sp.kind === 'counter' && f.t >= 3 && f.t <= (sp.duration ?? 42);
}

// ---------------------------------------------------------------- hits

type HitResult = 'hit' | 'block' | 'miss' | 'absorbed' | 'countered';

function hitFighter(s: MatchState, att: FighterState, def: FighterState, a: ActiveAttack, srcX: number, proj: boolean): HitResult {
  if (def.invuln > 0 || def.state === 'ko' || def.state === 'knockdown' || def.state === 'getup') return 'miss';
  if (def.state === 'grabbed' && !a.grabSlam) return 'miss';
  if (def.state === 'launched' && ext(def).juggle >= 3) return 'miss';
  const dir = (Math.sign(def.x - srcX) || att.facing) as 1 | -1;

  if (inCounterWindow(def)) {
    emit(s, { k: 'counter', who: def.idx });
    if (proj) return 'absorbed';
    def.sp = 1;
    def.sp2 = def.t;
    def.facing = att.x > def.x ? 1 : -1;
    s.hitstop = Math.max(s.hitstop, 10);
    hitFighter(s, def, att, {
      box: { x: 0, y: 0, w: 0, h: 0 }, dmg: specialOf(def).damage * powerOf(def), hitstun: 30, blockstun: 0, kb: 9,
      launch: -11, knockdown: true, unblockable: true, hitstop: 14, big: true, crit: true,
    }, def.x, false);
    return 'countered';
  }

  if (!a.unblockable && canBlock(def)) {
    const chip = Math.round(a.dmg * CHIP_DAMAGE);
    def.hp = Math.max(1, def.hp - chip);
    setState(def, 'blockstun');
    def.stun = a.blockstun;
    def.vx = dir * a.kb * 0.8;
    def.crouching = (def.held & IN.DOWN) !== 0;
    s.hitstop = Math.max(s.hitstop, 3);
    emit(s, { k: 'block', x: def.x - dir * 24, y: def.y - 130, by: att.idx });
    return 'block';
  }

  let dmg = a.dmg / ROSTER[def.fid].stats.defense;
  if (def.state === 'frozen') { def.frozen = 0; dmg *= 1.1; }
  dmg = Math.max(1, Math.round(dmg));

  if (isArmored(def) && !a.big && !a.launch && !a.knockdown && !a.unblockable) {
    def.hp = Math.max(0, def.hp - Math.round(dmg * 0.7));
    def.hitFlash = 6;
    s.hitstop = Math.max(s.hitstop, 4);
    emit(s, { k: 'hit', x: def.x - dir * 20, y: def.y - 140, big: false, by: att.idx, dmg, kick: !!a.kick, crit: false });
    if (def.hp > 0) return 'hit';
  } else {
    def.hp = Math.max(0, def.hp - dmg);
  }
  def.hitFlash = 8;

  const comboing = ['hitstun', 'launched', 'frozen', 'grabbed'].includes(def.state);
  att.combo = comboing ? att.combo + 1 : 1;
  if (att.combo >= 2) emit(s, { k: 'combo', who: att.idx, n: att.combo });

  const airborne = def.y < FLOOR_Y - 1;
  if (airborne || a.launch !== undefined || a.knockdown || def.hp <= 0) {
    if (def.state === 'launched') ext(def).juggle++;
    setState(def, 'launched');
    def.vy = a.launch ?? (airborne ? -6 : -8);
    if (def.hp <= 0) def.vy = Math.min(def.vy, -9);
    def.vx = dir * Math.max(3, a.kb * 0.8);
    def.y = Math.min(def.y, FLOOR_Y - 1);
  } else {
    setState(def, 'hitstun');
    def.stun = a.hitstun;
    def.vx = dir * a.kb;
    def.crouching = false;
  }
  def.sp = 0;
  def.sp2 = 0;
  s.hitstop = Math.max(s.hitstop, a.hitstop);
  const ender = att.combo >= 3 && (!!a.big || a.launch !== undefined || !!a.knockdown);
  emit(s, { k: 'hit', x: def.x - dir * 20, y: def.y - 140, big: !!a.big, by: att.idx, dmg, kick: !!a.kick, crit: !!a.crit || ender });
  if (a.big) emit(s, { k: 'shake', amt: a.hitstop >= 12 ? 10 : 6 });
  if (a.ouch) emit(s, { k: 'ouch', who: def.idx });
  return 'hit';
}

// ---------------------------------------------------------------- moves

function startMove(s: MatchState, f: FighterState, id: string) {
  const m = MOVES[id];
  setState(f, 'attack');
  f.move = id;
  f.moveHit = false;
  if (!m.air) f.vx = 0;
  emit(s, { k: 'whoosh', who: f.idx, heavy: !!m.big });
}

function moveAttack(f: FighterState, m: MoveData): ActiveAttack {
  return {
    box: m.hit, dmg: m.dmg * powerOf(f), hitstun: m.hitstun, blockstun: m.blockstun, kb: m.kb,
    knockdown: m.knockdown, hitstop: m.hitstop, big: m.big, unblockable: m.unblockable, kick: m.kick,
  };
}

function tryStartSpecial(s: MatchState, f: FighterState, o: FighterState): boolean {
  if (f.cooldown > 0 || f.specialLock > 0) return false;
  const useFid = f.stolen >= 0 ? f.stolen : f.fid;
  const sp = ROSTER[useFid].special;
  if ((sp.kind === 'projectile' || sp.kind === 'steal')
    && s.projs.some((p) => p.owner === f.idx && p.shape !== 'shockwave')) return false;
  if (f.stolen >= 0) {
    f.stolen = -1;
    o.specialLock = 0;
  }
  setState(f, 'special');
  ext(f).spFid = useFid;
  f.sp = 0;
  f.sp2 = 0;
  f.moveHit = false;
  f.vx = 0;
  f.crouching = false;
  f.cooldown = sp.cooldown;
  emit(s, { k: 'special', who: f.idx, fid: useFid, name: sp.name });
  return true;
}

const PROJ_SIZE: Record<string, [number, number]> = {
  fireball: [46, 46], hook: [40, 22], ice: [48, 40], hat: [64, 26], laser: [96, 14], acid: [34, 30],
  lightning: [74, 42], cash: [42, 24], shockwave: [70, 50], beam: [70, 26],
};

function spawnProjectiles(s: MatchState, f: FighterState, sp: SpecialConfig) {
  const n = sp.count ?? 1;
  const shape = sp.shape ?? 'fireball';
  const [w, h] = PROJ_SIZE[shape];
  for (let i = 0; i < n; i++) {
    const p: Projectile = {
      id: s.nextId++, owner: f.idx, x: f.x + f.facing * 55, y: f.y - (shape === 'laser' ? 178 : 140),
      vx: f.facing * (sp.speed ?? 10), vy: n > 1 ? (i - (n - 1) / 2) * (sp.spread ?? 1.5) : 0,
      shape, effect: sp.effect ?? 'none', color: sp.color,
      dmg: Math.round((sp.damage * powerOf(f)) / (n > 1 ? 1.6 : 1) / (sp.hits ?? 1)),
      hits: sp.hits ?? 1, hitCd: 0, ttl: sp.range ?? 150, age: 0, w, h,
      boomerang: !!sp.boomerang, returning: false, gravity: 0,
    };
    if (shape === 'acid') { p.vy = -6; p.gravity = 0.32; }
    s.projs.push(p);
  }
  emit(s, { k: 'projectile', who: f.idx, shape });
}

function specialState(s: MatchState, f: FighterState, o: FighterState) {
  const sp = specialOf(f);
  const t = f.t;
  const su = sp.startup ?? 12;
  const pw = powerOf(f);
  const dmg = sp.damage * pw;
  let atk: ActiveAttack | null = null;

  switch (sp.kind) {
    case 'projectile':
    case 'steal':
      if (t === su) {
        spawnProjectiles(s, f, sp);
        if (sp.effect === 'stealth') f.invisible = 180;
      }
      if (t >= su + 18) toIdle(s, f);
      break;

    case 'uppercut':
      if (t < su + 4) f.invuln = 2;
      if (t === su) { f.vy = -16; f.vx = f.facing * 2.5; f.y -= 1; }
      if (t >= su && t < su + 16 && !f.moveHit && f.sp === 0) {
        atk = { box: { x: -5, y: -235, w: 85, h: 210 }, dmg, hitstun: 30, blockstun: 16, kb: 4, launch: -13, hitstop: 10, big: true };
      }
      if (f.sp === 1 && ++f.sp2 > 14) toIdle(s, f);
      break;

    case 'teleport':
      if (t < su) { f.invisible = 2; f.invuln = 2; }
      if (t === su) {
        const side = o.x >= f.x ? 1 : -1; // we are on the -side of o, appear on the +side
        let nx = o.x + side * 85;
        if (nx < WALL_L + 10 || nx > WALL_R - 10) nx = o.x - side * 85;
        f.x = Math.min(WALL_R, Math.max(WALL_L, nx));
        f.y = FLOOR_Y;
        f.vy = 0;
        f.facing = o.x > f.x ? 1 : -1;
        f.invisible = 6;
      }
      if (t >= su + 6 && t < su + 11 && !f.moveHit) atk = { ...moveAttack(f, MOVES.tpkick), dmg };
      if (t >= su + 28) toIdle(s, f);
      break;

    case 'charge': {
      const dur = sp.duration ?? 20;
      if (t >= su && t < su + dur && !f.moveHit) {
        f.vx = f.facing * (sp.speedX ?? 10);
        atk = {
          box: sp.air ? { x: -10, y: -175, w: 100, h: 80 } : { x: -5, y: -165, w: 90, h: 130 },
          dmg, hitstun: 26, blockstun: 14, kb: 10, knockdown: true, hitstop: 9, big: true, kick: !!sp.air,
        };
      } else if (t >= su) f.vx *= 0.75;
      if (f.moveHit && f.sp === 0) { f.sp = 1; f.sp2 = t; f.vx = -f.facing * 2; }
      if (t >= su + dur + 16 || (f.sp === 1 && t >= f.sp2 + 18)) toIdle(s, f);
      break;
    }

    case 'counter':
      if (f.sp === 1) { if (t >= f.sp2 + 22) toIdle(s, f); }
      else if (t >= (sp.duration ?? 42) + 14) toIdle(s, f);
      break;

    case 'flurry': {
      const k = t - su;
      if (k >= 0 && k < 36) {
        f.vx = f.facing * 1.8;
        if (k % 6 === 0) f.moveHit = false;
        const last = k >= 30;
        if (k % 6 < 3 && !f.moveHit) {
          atk = {
            box: { x: 10, y: -180, w: 95, h: 80 }, dmg: dmg / 6, hitstun: last ? 24 : 16, blockstun: 9,
            kb: last ? 9 : 1.2, launch: last ? -8 : undefined, hitstop: last ? 9 : 3, big: last, crit: last,
          };
        }
      } else f.vx *= 0.7;
      if (k >= 36 + 16) toIdle(s, f);
      break;
    }

    case 'slam':
      if (t === su) {
        const wave: Projectile = {
          id: s.nextId++, owner: f.idx, x: f.x + f.facing * 90, y: FLOOR_Y - 26, vx: f.facing * (sp.speed ?? 9), vy: 0,
          shape: 'shockwave', effect: 'none', color: sp.color, dmg: Math.round(dmg * 0.55), hits: 1, hitCd: 0,
          ttl: 70, age: 0, w: 70, h: 50, boomerang: false, returning: false, gravity: 0,
        };
        s.projs.push(wave);
        emit(s, { k: 'slam', who: f.idx, x: f.x + f.facing * 90 });
        emit(s, { k: 'shake', amt: 8 });
      }
      if (t >= su && t < su + 4 && !f.moveHit) {
        atk = { box: { x: 10, y: -130, w: 125, h: 130 }, dmg, hitstun: 30, blockstun: 18, kb: 6, launch: -9, hitstop: 12, big: true };
      }
      if (t >= su + 32) toIdle(s, f);
      break;

    case 'lowblow':
      if (t >= su && t < su + 5 && !f.moveHit) {
        atk = { box: { x: 10, y: -95, w: 95, h: 75 }, dmg, hitstun: 60, blockstun: 0, kb: 2, unblockable: true, hitstop: 14, big: true, ouch: true };
      }
      if (t >= su + 30) toIdle(s, f);
      break;

    case 'grab':
      if (f.sp === 0) {
        if (t >= su && t < su + 4 && Math.abs(o.x - f.x) < 105 && grounded(o) && o.invuln <= 0
          && GRABBABLE.includes(o.state) && !inCounterWindow(o)) {
          f.sp = 1;
          f.sp2 = t;
          setState(o, 'grabbed');
          o.vx = 0;
          o.vy = 0;
          s.projs = s.projs.filter((p) => p.owner !== o.idx || p.shape === 'shockwave');
          emit(s, { k: 'grab', who: f.idx });
        }
        if (f.sp === 0 && t >= su + 24) toIdle(s, f);
      } else {
        const gt = t - f.sp2;
        if (o.state === 'grabbed') {
          o.facing = (-f.facing) as 1 | -1;
          o.x = f.x + f.facing * (gt < 20 ? 40 : 30);
          o.y = FLOOR_Y - (gt < 20 ? Math.min(110, gt * 7) : Math.max(0, 110 - (gt - 20) * 22));
        }
        if (gt === 26 && o.state === 'grabbed') {
          o.y = FLOOR_Y - 1;
          hitFighter(s, f, o, {
            box: { x: 0, y: 0, w: 0, h: 0 }, dmg, hitstun: 0, blockstun: 0, kb: 5, launch: -6, knockdown: true,
            unblockable: true, hitstop: 14, big: true, grabSlam: true,
          }, f.x, false);
          emit(s, { k: 'slam', who: f.idx, x: o.x });
        }
        if (gt >= 46) toIdle(s, f);
      }
      break;

    case 'dive':
      if (f.sp === 0) {
        if (t === su) { f.vy = -12; f.vx = f.facing * 2; f.y -= 1; }
        if (t > su + 2 && (t >= su + 12 || f.vy >= 0)) f.sp = 1;
      }
      if (f.sp === 1) {
        f.vx = f.facing * 11;
        f.vy = 12;
        if (!f.moveHit) atk = { box: { x: -10, y: -130, w: 95, h: 120 }, dmg, hitstun: 24, blockstun: 14, kb: 8, knockdown: true, hitstop: 9, big: true, kick: true };
        else { f.sp = 2; f.vx = -f.facing * 4; f.vy = -7; }
      }
      if (f.sp === 3 && ++f.sp2 >= 16) toIdle(s, f);
      break;

    case 'burst':
      if (t === su) emit(s, { k: 'burst', who: f.idx, x: f.x, y: f.y - 100, color: sp.color });
      if (t >= su && t < su + 8 && !f.moveHit) {
        atk = { box: { x: -150, y: -230, w: 300, h: 240 }, dmg, hitstun: 24, blockstun: 14, kb: 10, launch: -9, hitstop: 10, big: true };
      }
      if (t >= su + 30) toIdle(s, f);
      break;

    case 'rage':
      if (t === su) {
        f.buff = sp.buffFrames ?? 360;
        f.buffMult = f.hp < f.maxHp * 0.3 ? (sp.lowHpMult ?? 1.6) : (sp.buffMult ?? 1.3);
        emit(s, { k: 'rage', who: f.idx });
        emit(s, { k: 'shake', amt: 5 });
      }
      if (t >= su + 26) toIdle(s, f);
      break;
  }
  atkOf.set(f, atk);
}

// ---------------------------------------------------------------- states

function actionable(s: MatchState, f: FighterState, o: FighterState, ctl: Ctl) {
  const h = f.held;
  const st = ROSTER[f.fid].stats;
  const dirX = (h & IN.RIGHT ? 1 : 0) - (h & IN.LEFT ? 1 : 0);

  if (ctl === 'full') {
    if (consume(f, IN.SPECIAL) && tryStartSpecial(s, f, o)) return;
    if (consume(f, IN.HEAVY)) { startMove(s, f, h & IN.DOWN ? 'sweep' : 'kick'); return; }
    if (consume(f, IN.LIGHT)) { startMove(s, f, h & IN.DOWN ? 'clow' : 'jab'); f.chain = 1; return; }
    if (h & IN.BLOCK) {
      if (f.state !== 'block') setState(f, 'block');
      f.crouching = (h & IN.DOWN) !== 0;
      f.vx = 0;
      return;
    }
  }
  if (ctl !== 'none') {
    if (consume(f, IN.TAUNT)) {
      setState(f, 'taunt');
      f.vx = 0;
      emit(s, { k: 'taunt', who: f.idx });
      return;
    }
    if (h & IN.UP) {
      setState(f, 'jump');
      f.vy = -st.jumpPower;
      f.vx = dirX * st.walkSpeed * 1.15;
      f.y -= 1;
      f.airAttack = false;
      f.crouching = false;
      emit(s, { k: 'jump', who: f.idx });
      return;
    }
    if (h & IN.DOWN) {
      if (f.state !== 'crouch') setState(f, 'crouch');
      f.crouching = true;
      f.vx = 0;
      return;
    }
  }
  f.crouching = false;
  if (ctl !== 'none' && dirX) {
    if (f.state !== 'walk') setState(f, 'walk');
    f.vx = dirX * st.walkSpeed * (dirX === f.facing ? 1 : 0.8);
  } else {
    if (f.state !== 'idle') setState(f, 'idle');
    f.vx = 0;
  }
}

function attackState(s: MatchState, f: FighterState, o: FighterState) {
  const m = MOVES[f.move];
  if (!m) { toIdle(s, f); return; }
  const fr = framesOf(f, m);
  const st = ROSTER[f.fid].stats;
  if (!m.air) f.vx = f.t < fr.su && m.step ? m.step * f.facing : f.vx * 0.7;
  if (f.t >= fr.su && f.t < fr.su + fr.ac && !f.moveHit) atkOf.set(f, moveAttack(f, m));

  // Chains / cancels once the attack connected (hit or block).
  if (f.moveHit && f.t >= fr.su && !m.air) {
    const isLight = f.move === 'jab' || f.move === 'clow';
    const down = (f.held & IN.DOWN) !== 0;
    if (isLight && (f.buf & IN.LIGHT) && f.chain < st.comboLength) {
      consume(f, IN.LIGHT);
      const c = f.chain;
      startMove(s, f, down ? 'clow' : 'jab');
      f.chain = c + 1;
      return;
    }
    if (isLight && (f.buf & IN.HEAVY)) {
      consume(f, IN.HEAVY);
      startMove(s, f, down ? 'sweep' : 'kick');
      return;
    }
    if ((f.buf & IN.SPECIAL) && f.cooldown <= 0) {
      consume(f, IN.SPECIAL);
      if (tryStartSpecial(s, f, o)) return;
    }
  }
  if (f.t >= fr.su + fr.ac + fr.re) {
    if (m.air) { setState(f, 'jump'); f.airAttack = true; }
    else toIdle(s, f);
  }
}

function runState(s: MatchState, f: FighterState, o: FighterState, ctl: Ctl) {
  atkOf.set(f, null);
  switch (f.state) {
    case 'idle': case 'walk': case 'crouch': case 'block':
      actionable(s, f, o, ctl);
      break;
    case 'jump':
      if (ctl === 'full' && !f.airAttack) {
        if (consume(f, IN.HEAVY)) { startMove(s, f, 'akick'); f.airAttack = true; }
        else if (consume(f, IN.LIGHT)) { startMove(s, f, 'ajab'); f.airAttack = true; }
      }
      break;
    case 'attack':
      attackState(s, f, o);
      break;
    case 'special':
      specialState(s, f, o);
      break;
    case 'hitstun': case 'blockstun':
      f.vx *= 0.85;
      if (--f.stun <= 0) toIdle(s, f);
      break;
    case 'knockdown':
      f.vx *= 0.8;
      if (--f.stun <= 0) { setState(f, 'getup'); f.invuln = 18; }
      break;
    case 'getup':
      f.invuln = Math.max(f.invuln, 2);
      if (f.t >= 16) toIdle(s, f);
      break;
    case 'frozen':
      f.vx *= 0.9;
      if (--f.frozen <= 0) toIdle(s, f);
      break;
    case 'grabbed': {
      const g = o;
      if (g.state !== 'special' || specialOf(g).kind !== 'grab' || g.sp !== 1) {
        setState(f, 'launched');
        f.vy = -4;
        f.y = Math.min(f.y, FLOOR_Y - 1);
      }
      break;
    }
    case 'taunt':
      f.vx = 0;
      if (f.t >= 60) toIdle(s, f);
      break;
    case 'launched': case 'ko': case 'dizzy': case 'victory':
      if (grounded(f)) f.vx *= 0.85;
      break;
  }
}

function onLand(s: MatchState, f: FighterState) {
  switch (f.state) {
    case 'jump':
      toIdle(s, f);
      emit(s, { k: 'land', who: f.idx });
      break;
    case 'attack':
      if (MOVES[f.move]?.air) toIdle(s, f);
      break;
    case 'launched':
      ext(f).juggle = 0;
      emit(s, { k: 'land', who: f.idx });
      emit(s, { k: 'shake', amt: 3 });
      if (f.hp <= 0) {
        setState(f, s.phase === 'finish' && s.matchWinner !== f.idx ? 'dizzy' : 'ko');
      } else {
        setState(f, 'knockdown');
        f.stun = 34;
      }
      f.vx *= 0.5;
      break;
    case 'special': {
      const k = specialOf(f).kind;
      if (k === 'uppercut') { f.sp = 1; f.sp2 = 0; f.vx = 0; }
      else if (k === 'dive') { f.sp = 3; f.sp2 = 0; f.vx = 0; }
      break;
    }
  }
}

function physics(s: MatchState, f: FighterState) {
  if (f.state === 'grabbed') return;
  const air = f.y < FLOOR_Y;
  if (air) f.vy += GRAVITY;
  f.x += f.vx;
  f.y += f.vy;
  if (f.y >= FLOOR_Y) {
    const landed = air && f.vy >= 0;
    f.y = FLOOR_Y;
    f.vy = 0;
    if (landed) onLand(s, f);
  }
  f.x = Math.min(WALL_R, Math.max(WALL_L, f.x));
}

function pushApart(s: MatchState) {
  const [a, b] = s.fighters;
  if (a.state === 'grabbed' || b.state === 'grabbed') return;
  if (a.invisible > 0 && a.state === 'special' && specialOf(a).kind === 'teleport') return;
  if (b.invisible > 0 && b.state === 'special' && specialOf(b).kind === 'teleport') return;
  if (Math.abs(a.y - b.y) > 140) return;
  const dx = b.x - a.x;
  const min = 58;
  if (Math.abs(dx) >= min) return;
  const sign = Math.sign(dx) || a.facing;
  const push = (min - Math.abs(dx)) / 2;
  a.x -= sign * push;
  b.x += sign * push;
  for (const f of [a, b]) f.x = Math.min(WALL_R, Math.max(WALL_L, f.x));
  // If one is pinned on a wall, push the other one out.
  const ndx = b.x - a.x;
  if (Math.abs(ndx) < min - 0.5) {
    if (a.x <= WALL_L || a.x >= WALL_R) b.x = a.x + sign * min;
    else a.x = b.x - sign * min;
  }
}

function updateFighters(s: MatchState, ctl: [Ctl, Ctl]) {
  const [a, b] = s.fighters;
  for (const f of s.fighters) {
    if (f.cooldown > 0) f.cooldown--;
    if (f.invisible > 0) f.invisible--;
    if (f.invuln > 0) f.invuln--;
    if (f.hitFlash > 0) f.hitFlash--;
    if (f.specialLock > 0) f.specialLock--;
    if (f.buff > 0 && --f.buff === 0) f.buffMult = 1;
    f.t++;
  }
  runState(s, a, b, ctl[0]);
  runState(s, b, a, ctl[1]);
  physics(s, a);
  physics(s, b);
  pushApart(s);
  for (const f of s.fighters) {
    const o = other(s, f);
    if ((ACTIONABLE.includes(f.state) || f.state === 'getup') && grounded(f) && Math.abs(o.x - f.x) > 2) {
      f.facing = o.x > f.x ? 1 : -1;
    }
  }
  // Melee hit detection (after movement so boxes line up with what is drawn).
  for (const f of s.fighters) {
    const atk = atkOf.get(f);
    if (!atk || f.moveHit) continue;
    const o = other(s, f);
    if (overlap(worldBox(f, atk.box), hurtbox(o))) {
      const r = hitFighter(s, f, o, atk, f.x, false);
      if (r !== 'miss') f.moveHit = true;
    }
  }
}

function updateProjectiles(s: MatchState) {
  const dead = new Set<number>();
  for (const p of s.projs) {
    p.age++;
    p.ttl--;
    if (p.hitCd > 0) p.hitCd--;
    const owner = s.fighters[p.owner];
    if (p.boomerang) {
      if (!p.returning && p.age > 28) p.returning = true;
      if (p.returning) {
        const sp = Math.abs(p.vx) || 10;
        p.vx = Math.sign(owner.x - p.x) * sp;
        p.vy = (owner.y - 140 - p.y) * 0.08;
        if (Math.abs(owner.x - p.x) < 40) dead.add(p.id);
      }
    }
    p.vy += p.gravity;
    p.x += p.vx;
    p.y += p.vy;
    if (p.shape === 'acid' && p.y >= FLOOR_Y - 12) { dead.add(p.id); emit(s, { k: 'clash', x: p.x, y: FLOOR_Y - 10 }); }
    if (p.ttl <= 0 || p.x < -80 || p.x > 1360) dead.add(p.id);
    if (dead.has(p.id)) continue;

    const def = s.fighters[1 - p.owner];
    const pr = { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h };
    if (p.hitCd === 0 && overlap(pr, hurtbox(def))) {
      const big = p.shape === 'fireball' || p.shape === 'shockwave' || p.shape === 'ice';
      const r = hitFighter(s, owner, def, {
        box: { x: 0, y: 0, w: 0, h: 0 }, dmg: p.dmg, hitstun: p.hits > 1 ? 16 : 22, blockstun: 12,
        kb: p.shape === 'hook' ? 0 : 5, hitstop: big ? 7 : 5, big, launch: p.shape === 'shockwave' ? -8 : undefined,
      }, p.x - Math.sign(p.vx || 1) * 100, true);
      if (r === 'absorbed') { dead.add(p.id); continue; }
      if (r === 'miss') continue;
      if (r === 'hit' && def.hp > 0) {
        if (p.effect === 'pull' && def.state === 'hitstun') {
          const target = owner.x + owner.facing * 90;
          def.vx = (target - def.x) / 6.5;
          def.stun = 42;
          emit(s, { k: 'pull', who: p.owner });
        } else if (p.effect === 'freeze' && (def.state === 'hitstun' || def.state === 'launched')) {
          if (def.state === 'hitstun') {
            setState(def, 'frozen');
            def.frozen = 75;
            def.vx = 0;
          }
          emit(s, { k: 'freeze', who: def.idx });
        } else if (p.effect === 'steal') {
          owner.stolen = def.fid;
          def.specialLock = 600;
          emit(s, { k: 'steal', who: p.owner, fid: def.fid });
        }
      }
      p.hits--;
      p.hitCd = 8;
      if (p.hits <= 0 || p.shape === 'hook') dead.add(p.id);
    }
  }
  // projectile clashes
  for (const p of s.projs) {
    if (dead.has(p.id)) continue;
    for (const q of s.projs) {
      if (q.owner === p.owner || dead.has(q.id) || q.id === p.id) continue;
      if (Math.abs(p.x - q.x) < (p.w + q.w) / 2 && Math.abs(p.y - q.y) < (p.h + q.h) / 2) {
        dead.add(p.id);
        dead.add(q.id);
        emit(s, { k: 'clash', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      }
    }
  }
  if (dead.size) s.projs = s.projs.filter((p) => !dead.has(p.id));
}

function checkRoundEnd(s: MatchState) {
  const [a, b] = s.fighters;
  const ko0 = a.hp <= 0;
  const ko1 = b.hp <= 0;
  const timeUp = s.timer <= 0;
  if (!ko0 && !ko1 && !timeUp) return;

  let w: 0 | 1 | 2;
  if (ko0 && ko1) w = 2;
  else if (ko0) w = 1;
  else if (ko1) w = 0;
  else w = a.hp === b.hp ? 2 : a.hp > b.hp ? 0 : 1;
  s.roundWinner = w;
  if (w === 2) { a.wins++; b.wins++; } else s.fighters[w].wins++;
  if (a.wins >= ROUNDS_TO_WIN && b.wins >= ROUNDS_TO_WIN) { a.wins = ROUNDS_TO_WIN - 1; b.wins = ROUNDS_TO_WIN - 1; }

  s.phaseT = 0;
  for (const p of s.projs) p.ttl = Math.min(p.ttl, 1);
  const koText = w === 2 ? (timeUp ? 'TIME!' : 'DOUBLE K.O.') : timeUp ? 'TIME!' : 'K.O.';
  emit(s, { k: 'announce', text: koText, style: timeUp ? 'time' : 'ko' });
  const final = w !== 2 && s.fighters[w].wins >= ROUNDS_TO_WIN;
  if (!timeUp) {
    emit(s, { k: 'ko', who: w === 2 ? 0 : 1 - w, final });
    s.slowmo = 70; // half-speed for ~1s on the KO hit
  }
  s.perfect = w !== 2 && s.fighters[w].hp >= s.fighters[w].maxHp;

  if (w !== 2 && s.fighters[w].wins >= ROUNDS_TO_WIN) {
    s.matchWinner = w;
    s.phase = 'finish';
    const L = s.fighters[1 - w];
    if (L.state !== 'launched') {
      setState(L, 'dizzy');
      L.y = FLOOR_Y;
    }
    L.hp = Math.max(0, L.hp);
  } else {
    s.phase = 'roundEnd';
    for (const L of s.fighters) {
      if (w !== 2 && L.idx === w) continue;
      if (L.state !== 'launched' && L.hp <= 0) setState(L, 'ko');
      else if (L.state !== 'launched') setState(L, 'dizzy');
    }
  }
}

function startMoetality(s: MatchState) {
  const W = s.fighters[s.matchWinner as 0 | 1];
  const L = other(s, W);
  s.phase = 'moetality';
  s.phaseT = 0;
  s.moetality = true;
  setState(W, 'victory');
  W.vx = 0;
  W.facing = L.x > W.x ? 1 : -1;
  if (L.state !== 'dizzy') { setState(L, 'dizzy'); L.y = FLOOR_Y; L.vy = 0; }
  L.vx = 0;
  const m = ROSTER[W.fid].moetality;
  emit(s, { k: 'moetality', who: W.idx, fid: W.fid });
  emit(s, { k: 'announce', text: m.name.toUpperCase(), style: 'info' });
}

// ---------------------------------------------------------------- main step

/** Advance the match by one 60 Hz tick. inputs = packed input for P1 and P2. */
export function stepMatch(s: MatchState, inputs: [number, number]) {
  s.events = [];
  if (s.over) return;
  s.tick++;
  for (const f of s.fighters) {
    const i = inputs[f.idx] | 0;
    f.held = heldOf(i);
    const pr = pressedOf(i);
    if (pr) { f.buf |= pr; f.bufT = INPUT_BUFFER_FRAMES; }
  }
  if (s.hitstop > 0) { s.hitstop--; return; }
  if (s.slowmo > 0 && --s.slowmo % 2 === 1) return; // KO slow-mo: advance every other tick
  for (const f of s.fighters) if (f.bufT > 0 && --f.bufT === 0) f.buf = 0;

  s.phaseT++;
  switch (s.phase) {
    case 'intro': {
      if (s.phaseT === 1) {
        const final = s.fighters[0].wins === ROUNDS_TO_WIN - 1 && s.fighters[1].wins === ROUNDS_TO_WIN - 1;
        emit(s, { k: 'announce', text: final ? 'FINAL ROUND' : `ROUND ${s.round}`, style: 'round' });
      }
      if (s.phaseT === 75) emit(s, { k: 'announce', text: 'FIGHT!', style: 'fight' });
      updateFighters(s, ['none', 'none']);
      if (s.phaseT >= INTRO_FRAMES) { s.phase = 'fight'; s.phaseT = 0; }
      break;
    }
    case 'fight':
      s.timer--;
      updateFighters(s, ['full', 'full']);
      updateProjectiles(s);
      checkRoundEnd(s);
      break;
    case 'roundEnd':
      updateFighters(s, ['none', 'none']);
      updateProjectiles(s);
      if (s.phaseT === 35 && s.perfect) emit(s, { k: 'announce', text: 'PERFECT', style: 'perfect' });
      if (s.phaseT === 60) {
        const w = s.roundWinner;
        emit(s, { k: 'announce', text: w === 2 || w < 0 ? 'DRAW' : `${s.names[w as 0 | 1].toUpperCase()} WINS`, style: 'win' });
        if (w !== 2) {
          const W = s.fighters[w as 0 | 1];
          if (grounded(W) && ACTIONABLE.includes(W.state)) setState(W, 'victory');
        }
      }
      if (s.phaseT >= ROUND_END_FRAMES) { s.round++; startRound(s); }
      break;
    case 'finish': {
      const wi = s.matchWinner as 0 | 1;
      const W = s.fighters[wi];
      const ctl: [Ctl, Ctl] = wi === 0 ? ['finish', 'none'] : ['none', 'finish'];
      if (s.phaseT === 25 && s.perfect) emit(s, { k: 'announce', text: 'PERFECT', style: 'perfect' });
      if (s.phaseT === 50) emit(s, { k: 'announce', text: 'MOETALITY TIME!', sub: 'HOLD DOWN + SPECIAL', style: 'window' });
      if (s.phaseT >= 50 && (W.held & IN.DOWN) && grounded(W)
        && (ACTIONABLE.includes(W.state) || W.state === 'taunt') && consume(W, IN.SPECIAL)) {
        startMoetality(s);
        break;
      }
      updateFighters(s, ctl);
      if (s.phaseT >= FINISH_FRAMES) {
        const L = other(s, W);
        setState(L, 'ko');
        L.hp = 0;
        if (grounded(W)) setState(W, 'victory');
        s.phase = 'matchEnd';
        s.phaseT = 0;
        emit(s, { k: 'announce', text: `${s.names[wi].toUpperCase()} WINS`, style: 'win' });
      }
      break;
    }
    case 'moetality':
      updateFighters(s, ['none', 'none']);
      if (s.phaseT === MOETALITY_FRAMES - 70) emit(s, { k: 'announce', text: 'MOETALITY', style: 'moetality' });
      if (s.phaseT >= MOETALITY_FRAMES) {
        const wi = s.matchWinner as 0 | 1;
        s.phase = 'matchEnd';
        s.phaseT = 0;
        emit(s, { k: 'announce', text: `${s.names[wi].toUpperCase()} WINS`, sub: 'MOETALITY', style: 'win' });
      }
      break;
    case 'matchEnd':
      updateFighters(s, ['none', 'none']);
      if (s.phaseT >= MATCH_END_FRAMES) s.over = true;
      break;
  }
}

/** Seconds left on the round clock. */
export const clockSeconds = (s: MatchState) => Math.max(0, Math.ceil(s.timer / TICK_RATE));
