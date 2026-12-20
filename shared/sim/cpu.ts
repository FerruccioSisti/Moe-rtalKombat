// A simple CPU opponent for practice mode. It reads the match state and returns packed input.
import { IN, packInput } from '../constants';
import { ROSTER } from '../fighters';
import type { MatchState } from './types';

export type CpuLevel = 0 | 1 | 2;

interface Level { react: number; interval: number; aggro: number; special: number; moetality: number; }
const LEVELS: Level[] = [
  { react: 0.2, interval: 26, aggro: 0.4, special: 0.1, moetality: 0.4 },  // easy
  { react: 0.5, interval: 14, aggro: 0.6, special: 0.16, moetality: 0.75 }, // normal
  { react: 0.8, interval: 7, aggro: 0.8, special: 0.22, moetality: 1 },     // hard
];

type Plan = 'approach' | 'retreat' | 'wait' | 'light' | 'heavy' | 'sweep' | 'special' | 'jumpin' | 'crouch' | 'taunt';

export interface CpuBrain {
  level: CpuLevel;
  next: number;
  plan: Plan;
  planT: number;
  blockT: number;
  seenThreat: boolean;
  moeRoll: number;
  rand: () => number;
}

export function createCpu(level: CpuLevel, seed = Date.now()): CpuBrain {
  let x = seed >>> 0 || 1;
  const rand = () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
  return { level, next: 30, plan: 'wait', planT: 0, blockT: 0, seenThreat: false, moeRoll: rand(), rand };
}

export function cpuInput(s: MatchState, idx: 0 | 1, b: CpuBrain): number {
  const L = LEVELS[b.level];
  const f = s.fighters[idx];
  const o = s.fighters[1 - idx];
  const toward = o.x > f.x ? IN.RIGHT : IN.LEFT;
  const away = toward === IN.RIGHT ? IN.LEFT : IN.RIGHT;
  const dist = Math.abs(o.x - f.x);
  let held = 0;
  let pressed = 0;

  if (s.phase === 'finish' && s.matchWinner === idx) {
    if (b.moeRoll < L.moetality && s.phaseT >= 70 && s.phaseT <= 80) {
      held = IN.DOWN;
      if (s.phaseT === 78) pressed = IN.SPECIAL;
    }
    return packInput(held, pressed);
  }
  if (s.phase !== 'fight') return 0;

  // ---- defence: react once to each new threat
  const projThreat = s.projs.some((p) => p.owner !== idx && Math.abs(p.x - f.x) < 280 && Math.sign(p.vx) === Math.sign(f.x - p.x));
  const meleeThreat = (o.state === 'attack' || o.state === 'special') && o.t < 10 && dist < 230;
  const threat = projThreat || meleeThreat;
  if (threat && !b.seenThreat) {
    b.seenThreat = true;
    if (b.rand() < L.react) {
      const lowWave = s.projs.some((p) => p.owner !== idx && p.shape === 'shockwave');
      if (projThreat && (lowWave || b.rand() < 0.3)) { b.plan = 'jumpin'; b.planT = 1; }
      else b.blockT = 20;
    }
  }
  if (!threat) b.seenThreat = false;
  if (b.blockT > 0) {
    b.blockT--;
    return packInput(IN.BLOCK | (o.state === 'attack' && o.move === 'sweep' ? IN.DOWN : 0), 0);
  }

  // ---- combo follow-ups
  if (f.state === 'attack' && f.moveHit && (f.move === 'jab' || f.move === 'clow')) {
    if (b.rand() < L.aggro * 0.5) pressed |= b.rand() < 0.7 ? IN.LIGHT : IN.HEAVY;
    return packInput(f.move === 'clow' ? IN.DOWN : 0, pressed);
  }
  if (f.state === 'jump' && f.vy > 0 && dist < 160 && !f.airAttack) return packInput(0, IN.HEAVY);

  // ---- pick a plan every few frames
  if (--b.next <= 0) {
    b.next = L.interval + Math.floor(b.rand() * L.interval);
    b.planT = 0;
    const r = b.rand();
    const sp = ROSTER[f.fid].special;
    const ranged = sp.kind === 'projectile' || sp.kind === 'charge' || sp.kind === 'dive' || sp.kind === 'teleport';
    if (dist > 360) {
      b.plan = ranged && r < L.special * 2 ? 'special' : r < 0.8 ? 'approach' : 'wait';
    } else if (dist > 130) {
      b.plan = r < 0.5 ? 'approach' : r < 0.62 ? 'jumpin' : r < 0.62 + L.special ? 'special' : r < 0.9 ? 'wait' : 'retreat';
    } else {
      const a = L.aggro;
      b.plan = r < a * 0.45 ? 'light' : r < a * 0.7 ? 'heavy' : r < a * 0.85 ? 'sweep'
        : r < a * 0.85 + L.special ? 'special' : r < 0.93 ? 'retreat' : 'crouch';
    }
    if (f.hp > o.hp * 2 && b.rand() < 0.03) b.plan = 'taunt';
  }
  b.planT++;
  switch (b.plan) {
    case 'approach': held = toward; break;
    case 'retreat': held = away; break;
    case 'crouch': held = IN.DOWN; break;
    case 'jumpin': held = IN.UP | toward; if (b.planT > 2) b.plan = 'wait'; break;
    case 'light': if (b.planT === 1) pressed = IN.LIGHT; break;
    case 'heavy': if (b.planT === 1) pressed = IN.HEAVY; break;
    case 'sweep': held = IN.DOWN; if (b.planT === 1) pressed = IN.HEAVY; break;
    case 'special': if (b.planT === 1) pressed = IN.SPECIAL; break;
    case 'taunt': if (b.planT === 1) pressed = IN.TAUNT; break;
    case 'wait': break;
  }
  return packInput(held, pressed);
}
