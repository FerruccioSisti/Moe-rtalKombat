// "Paper doll" fighter: the cropped head from the select image on top of a cartoon body made of
// shapes. The body is redrawn every frame from a pose (legs use 2-bone IK, arms use angles).
import Phaser from 'phaser';
import { ROSTER, type FighterConfig } from '../../shared/fighters';
import type { FighterState } from '../../shared/sim/types';
import { MOVES } from '../../shared/sim/moves';
import { specialOf } from '../../shared/sim/match';
import { headKey } from './art';

type V2 = [number, number];
export interface Pose {
  hipY: number;   // hip height above the feet
  lean: number;   // torso tilt, + = forward
  rot: number;    // whole-body rotation (KO / launched), + = forward
  head: number;   // extra head tilt
  dx: number;     // body x offset
  lift: number;   // lift whole body off the ground (flying kick)
  a1: V2;         // back arm  [shoulder angle from straight down, elbow bend]  (+ = forward)
  a2: V2;         // front arm
  f1: V2;         // back foot target (x, y) relative to the ground point
  f2: V2;         // front foot target
}

const BASE: Pose = { hipY: 92, lean: 0.06, rot: 0, head: 0, dx: 0, lift: 0, a1: [0.45, 1.75], a2: [0.8, 1.55], f1: [-22, 0], f2: [26, 0] };
const P = (o: Partial<Pose>): Pose => ({ ...BASE, ...o });
const CROUCH: Partial<Pose> = { hipY: 56, f1: [-26, 0], f2: [34, 0], lean: 0.22, a1: [0.7, 1.7], a2: [1.0, 1.5] };
const JUMP: Partial<Pose> = { hipY: 96, f1: [-16, -34], f2: [22, -46], a1: [0.9, 1.9], a2: [1.2, 1.7], lean: 0.1 };

/** Lighten (+) / darken (-) a hex color. */
export function shade(c: number, amt: number): number {
  let r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
const mix = (a: number, b: number, t: number) => {
  const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t;
  const g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t;
  const bl = (a & 255) * (1 - t) + (b & 255) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};

function ik(ax: number, ay: number, bx: number, by: number, l1: number, l2: number) {
  let dx = bx - ax, dy = by - ay;
  let d = Math.hypot(dx, dy);
  const maxD = l1 + l2 - 0.5;
  if (d > maxD) { dx *= maxD / d; dy *= maxD / d; d = maxD; }
  d = Math.max(d, 4);
  const a = Math.acos(Phaser.Math.Clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const ang = Math.atan2(dy, dx) - a; // knee bends forward (+x)
  return { kx: ax + Math.cos(ang) * l1, ky: ay + Math.sin(ang) * l1, fx: ax + dx, fy: ay + dy };
}

// ------------------------------------------------------------------ poses

function attackPose(f: FighterState): Pose {
  const m = MOVES[f.move];
  const as = ROSTER[f.fid].stats.attackSpeed;
  const su = m ? Math.round(m.startup * as) : 4;
  const act = f.t >= su && f.t < su + (m?.active ?? 3) + 4;
  switch (f.move) {
    case 'jab': return P(act ? { a2: [1.57, 0.05], lean: 0.18, f2: [36, 0] } : { a2: [0.6, 2.3], lean: 0.1 });
    case 'kick': return P(act ? { f2: [98, -112], f1: [-22, 0], lean: -0.38, a1: [0.9, 1.8], a2: [0.6, 1.9] } : { f2: [30, -44], lean: -0.1 });
    case 'clow': return P({ ...CROUCH, a2: act ? [1.4, 0.05] : [0.8, 2.0] });
    case 'sweep': return P(act ? { hipY: 46, f2: [120, -4], f1: [-30, 0], lean: 0.4, a1: [0.3, 0.3], a2: [1.2, 0.4] } : { ...CROUCH, f2: [44, -8] });
    case 'ajab': return P({ ...JUMP, a2: act ? [1.05, 0.08] : [0.5, 2.0] });
    case 'akick': return P(act ? { ...JUMP, f2: [82, -26], lean: -0.15 } : { ...JUMP });
  }
  return P({});
}

function specialPose(f: FighterState, clock: number): Pose {
  const sp = specialOf(f);
  const t = f.t;
  const su = sp.startup ?? 12;
  switch (sp.kind) {
    case 'projectile': case 'steal':
      if (sp.shape === 'laser') return P({ lean: 0.18, head: 0.15, a1: [0.1, 0.4], a2: [0.15, 0.4] });
      return P(t < su ? { a2: [-0.9, 1.3], lean: -0.12, f2: [22, 0] } : { a2: [1.57, 0], a1: [-0.3, 0.6], lean: 0.22, f2: [42, 0] });
    case 'uppercut':
      return t < su ? P(CROUCH) : P({ a2: [3.05, 0.05], a1: [0.4, 1.6], f1: [-10, -22], f2: [16, -36], lean: 0.05 });
    case 'teleport':
      return t < su + 4 ? P({ lean: -0.1, a1: [0.2, 0.4], a2: [0.2, 0.4] }) : P({ f2: [100, -120], f1: [-22, 0], lean: -0.4 });
    case 'charge':
      if (sp.air) return P({ lift: 44, f2: [96, -62], f1: [-24, -40], lean: -0.3, a1: [-0.6, 0.6], a2: [0.5, 1.4] });
      {
        const ph = clock * 0.6;
        return P({ lean: 0.55, a1: [-0.7, 0.5], a2: [0.9, 0.4], f1: [-10 + Math.sin(ph) * 26, -Math.max(0, Math.cos(ph)) * 12], f2: [14 - Math.sin(ph) * 26, -Math.max(0, -Math.cos(ph)) * 12] });
      }
    case 'counter':
      if (f.sp === 1 && t - f.sp2 < 12) return P({ a2: [1.57, 0], lean: 0.3, f2: [44, 0] });
      return P({ a1: [1.45, 2.4], a2: [1.55, 2.3], lean: -0.2, head: -0.1 });
    case 'flurry': {
      const k = t - su;
      if (k < 0) return P({ a2: [0.6, 2.3] });
      const alt = Math.floor(k / 3) % 2 === 0;
      return P({ lean: 0.22, a1: alt ? [1.57, 0.05] : [0.6, 2.2], a2: alt ? [0.6, 2.2] : [1.57, 0.05], f2: [40, 0] });
    }
    case 'slam':
      return t < su ? P({ a1: [3.0, 0.25], a2: [3.05, 0.2], lean: -0.22, hipY: 96 }) : P({ a1: [1.6, 0.1], a2: [1.7, 0.1], lean: 0.5, hipY: 78, f2: [44, 0] });
    case 'lowblow': {
      const k = Math.min(1, t / su);
      return P({ hipY: 92 - 58 * k, f1: [-22 - 56 * k, 0], f2: [26 + 52 * k, 0], a2: t >= su ? [1.35, 0.02] : [0.6, 2.2], a1: [-0.7, 0.6], lean: 0.1 });
    }
    case 'grab':
      if (f.sp === 1) return t - f.sp2 < 20 ? P({ a1: [2.9, 0.3], a2: [2.95, 0.25], lean: -0.1 }) : P({ a1: [1.8, 0.2], a2: [1.8, 0.2], lean: 0.45, hipY: 76 });
      return P({ a1: [1.35, 0.25], a2: [1.45, 0.2], lean: 0.25, f2: [40, 0] });
    case 'dive':
      if (f.sp === 1) return P({ rot: 0.75, a1: [2.0, 0.05], a2: [2.1, 0.05], f1: [-20, -10], f2: [0, -10] });
      if (f.sp === 3) return P(CROUCH);
      return P(JUMP);
    case 'burst':
      return t < su ? P({ ...CROUCH, a1: [1.4, 2.4], a2: [1.5, 2.3] }) : P({ a1: [-1.6, 0.1], a2: [1.6, 0.1], f1: [-40, 0], f2: [40, 0], lean: -0.1, head: -0.2 });
    case 'rage':
      return P({ a1: [0.25, 0.6], a2: [0.3, 0.6], lean: -0.25, head: -0.35, dx: Math.sin(clock * 2.5) * 2, f1: [-34, 0], f2: [34, 0], hipY: 84 });
  }
  return P({});
}

function tauntPose(style: string, t: number, clock: number): Pose {
  switch (style) {
    case 'flex': return P({ a1: [1.6, 2.5], a2: [1.6, 2.5], lean: -0.05, hipY: 92 + Math.sin(t * 0.3) * 2 });
    case 'glasses': return P({ a2: t > 8 && t < 50 ? [2.25, 2.65] : [0.8, 1.55], a1: [0.2, 0.4], head: t > 8 && t < 50 ? 0.08 : 0 });
    case 'laugh': return P({ lean: -0.25 - Math.sin(clock * 0.9) * 0.05, head: -0.3, a1: [0.5, 1.4], a2: [0.6, 1.4], hipY: 92 + Math.sin(clock * 0.9) * 2 });
    case 'point': return P({ a2: [1.6, 0], a1: [0.2, 0.5], lean: 0.06 });
    case 'bow': return P({ lean: 0.7 * Math.sin(Math.min(1, t / 60) * Math.PI), a1: [0.15, 0.2], a2: [0.2, 0.2] });
    case 'shrug': return P({ a1: [0.9, 1.1], a2: [1.0, 1.0], head: 0.15 });
  }
  return P({});
}

export function poseFor(f: FighterState, clock: number): Pose | null {
  const t = f.t;
  const walk = ROSTER[f.fid].stats.walkSpeed / 4.2;
  switch (f.state) {
    case 'idle': {
      const b = Math.sin(clock * 0.08) * 2.5;
      return P({ hipY: 92 + b, a2: [0.8 + b * 0.02, 1.55], a1: [0.45, 1.75 - b * 0.03] });
    }
    case 'walk': {
      const ph = t * 0.22 * walk;
      const sw = Math.sin(ph);
      return P({ f1: [-4 + sw * 24, -Math.max(0, Math.cos(ph)) * 10], f2: [8 - sw * 24, -Math.max(0, -Math.cos(ph)) * 10], hipY: 92 + Math.abs(Math.cos(ph)) * 2, lean: 0.1 });
    }
    case 'crouch': return P(CROUCH);
    case 'block': case 'blockstun': {
      const extra = f.state === 'blockstun' ? { dx: -3 } : {};
      return f.crouching ? P({ ...CROUCH, a1: [1.2, 2.2], a2: [1.3, 2.1], ...extra }) : P({ lean: -0.08, a1: [1.2, 2.1], a2: [1.35, 2.0], ...extra });
    }
    case 'jump': return P(f.vy < -4 ? { ...JUMP, f1: [-10, -14], f2: [14, -20] } : JUMP);
    case 'attack': return attackPose(f);
    case 'special': return specialPose(f, clock);
    case 'hitstun': return P({ lean: -0.35, head: -0.35, dx: -6, a1: [-0.4, 0.6], a2: [0.1, 0.9], f1: [-30, 0], f2: [20, 0] });
    case 'launched': return P({ rot: -Math.min(1.35, 0.35 + t * 0.07), a1: [-1.2, 0.3], a2: [2.2, 0.4], f1: [-20, -30], f2: [30, -10], lean: -0.2 });
    case 'knockdown': case 'ko': return P({ rot: -Math.PI / 2, lean: 0, a1: [2.6, 0.3], a2: [2.9, 0.2], f1: [-10, 0], f2: [14, -4], head: -0.2 });
    case 'getup': return P({ rot: -Math.PI / 2 * Math.max(0, 1 - t / 16), ...CROUCH });
    case 'frozen': return null; // keep the pose they were hit in
    case 'grabbed': return P({ rot: -0.3, a1: [-0.5, 0.3], a2: [0.5, 0.3], f1: [-10, -10], f2: [20, -20], lean: -0.3 });
    case 'taunt': return tauntPose(ROSTER[f.fid].taunt.style, t, clock);
    case 'dizzy': {
      const w = Math.sin(clock * 0.1);
      return P({ lean: w * 0.25, head: -w * 0.3, a1: [0.1, 0.2], a2: [0.2, 0.2], dx: w * 4, hipY: 88 });
    }
    case 'victory': {
      const b = Math.abs(Math.sin(clock * 0.12));
      return P({ a2: [3.0 - b * 0.2, 0.15], a1: [0.3, 0.5], hipY: 92 + b * 4, lean: -0.05 });
    }
  }
  return P({});
}

/** A standalone fighter state for menus (select screen previews). */
export function demoFighter(fid: number, facing: 1 | -1): FighterState {
  return {
    idx: 0, fid, x: 0, y: 0, vx: 0, vy: 0, facing, hp: 1, maxHp: 1, state: 'idle', t: 0, move: '', moveHit: false,
    chain: 0, stun: 0, crouching: false, airAttack: false, cooldown: 0, frozen: 0, invisible: 0, buff: 0, buffMult: 1,
    invuln: 0, stolen: -1, specialLock: 0, sp: 0, sp2: 0, combo: 0, held: 0, buf: 0, bufT: 0, hitFlash: 0, wins: 0,
    spFid: fid, juggle: 0,
  };
}

// ------------------------------------------------------------------ view

export interface ViewFx {
  ox: number; oy: number; sx: number; sy: number; alpha: number; rot: number;
  tint: number | null; tintAmt: number; hidden: boolean;
}

export class FighterView {
  scene: Phaser.Scene;
  cfg!: FighterConfig;
  fid = -1;
  root: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  private gBack: Phaser.GameObjects.Graphics;
  private gBody: Phaser.GameObjects.Graphics;
  private gFront: Phaser.GameObjects.Graphics;
  head: Phaser.GameObjects.Image;
  pose: Pose = P({});
  scale: number;
  clock = 0;
  fx: ViewFx = { ox: 0, oy: 0, sx: 1, sy: 1, alpha: 1, rot: 0, tint: null, tintAmt: 0, hidden: false };
  /** Pose override (Moetality director). */
  forcePose: Partial<Pose> | null = null;
  headTop = { x: 0, y: 0 };
  hand = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, fid: number, scale = 1) {
    this.scene = scene;
    this.scale = scale;
    this.shadow = scene.add.ellipse(0, 0, 110 * scale, 18 * scale, 0x000000, 0.45);
    this.gBack = scene.add.graphics();
    this.gBody = scene.add.graphics();
    this.head = scene.add.image(0, 0, '__WHITE');
    this.gFront = scene.add.graphics();
    this.root = scene.add.container(0, 0, [this.gBack, this.gBody, this.head, this.gFront]);
    this.setFighter(fid);
  }

  setFighter(fid: number) {
    if (fid === this.fid) return;
    this.fid = fid;
    this.cfg = ROSTER[fid];
    this.head.setTexture(headKey(fid));
    const hs = this.cfg.art.body.headScale ?? 1;
    const w = 66 * hs;
    this.head.setDisplaySize(w, (w * this.head.height) / this.head.width);
  }

  setDepth(d: number) { this.shadow.setDepth(d - 1); this.root.setDepth(d); return this; }
  setVisible(v: boolean) { this.root.setVisible(v); this.shadow.setVisible(v); }

  destroy() { this.root.destroy(); this.shadow.destroy(); }

  /** Update from a fighter state. dt in ms. floorY = where the shadow sits. */
  update(f: FighterState, x: number, y: number, floorY: number, dt: number) {
    this.clock += dt / 16.67;
    const target = poseFor(f, this.clock);
    if (target) {
      const fast = f.state === 'attack' || f.state === 'special' || f.state === 'hitstun';
      const k = 1 - Math.pow(1 - (fast ? 0.6 : 0.3), dt / 16.67);
      const p = this.pose;
      const tp = this.forcePose ? { ...target, ...this.forcePose } : target;
      p.hipY += (tp.hipY - p.hipY) * k;
      p.lean += (tp.lean - p.lean) * k;
      p.rot += (tp.rot - p.rot) * k;
      p.head += (tp.head - p.head) * k;
      p.dx += (tp.dx - p.dx) * k;
      p.lift += (tp.lift - p.lift) * k;
      for (const key of ['a1', 'a2', 'f1', 'f2'] as const) {
        p[key] = [p[key][0] + (tp[key][0] - p[key][0]) * k, p[key][1] + (tp[key][1] - p[key][1]) * k];
      }
    }
    const fx = this.fx;
    const lying = Math.abs(this.pose.rot) > 1 ? Math.sin(Math.abs(this.pose.rot)) * 20 : 0;
    this.root.setPosition(x + fx.ox, y + fx.oy - lying * this.scale);
    this.root.setScale(f.facing * this.scale * fx.sx, this.scale * fx.sy);
    this.root.setRotation((this.pose.rot + fx.rot) * f.facing);
    let alpha = fx.alpha;
    if (f.invisible > 0) alpha *= f.state === 'special' && specialOf(f).kind === 'teleport' ? 0 : 0.1 + 0.06 * Math.sin(this.clock * 0.5);
    this.root.setAlpha(alpha);
    this.root.setVisible(!fx.hidden);
    const air = Math.max(0, floorY - y);
    this.shadow.setPosition(x + fx.ox, floorY + 4);
    this.shadow.setScale(Math.max(0.3, 1 - air / 400) * fx.sx, 1);
    this.shadow.setAlpha(fx.hidden ? 0 : 0.45 * alpha);

    // Color overrides
    let tint: number | null = null;
    let amt = 0;
    if (f.hitFlash > 4) { tint = 0xffffff; amt = 0.75; }
    else if (f.state === 'frozen') { tint = 0x9fe0ff; amt = 0.45; }
    if (fx.tint !== null) { tint = fx.tint; amt = fx.tintAmt; }
    this.draw(f, tint, amt);
    if (tint !== null && amt > 0) this.head.setTint(mix(0xffffff, tint, Math.min(1, amt * 1.1)));
    else this.head.clearTint();
  }

  private draw(f: FighterState, tint: number | null, amt: number) {
    const body = this.cfg.art.body;
    const b = body.build;
    const H = body.height ?? 1;
    const p = this.pose;
    const C = (c: number) => (tint !== null ? mix(c, tint, amt) : c);
    const OUT = C(0x120808);
    const gB = this.gBack, gM = this.gBody, gF = this.gFront;
    gB.clear(); gM.clear(); gF.clear();

    const up = { x: Math.sin(p.lean), y: -Math.cos(p.lean) };
    const fwd = { x: Math.cos(p.lean), y: Math.sin(p.lean) };
    const hip = { x: p.dx, y: -p.hipY * H - p.lift };
    const TORSO = 70 * H;
    const sh = { x: hip.x + up.x * TORSO, y: hip.y + up.y * TORSO };
    const at = (o: { x: number; y: number }, u: number, v: number) => ({ x: o.x + fwd.x * u + up.x * v, y: o.y + fwd.y * u + up.y * v });

    // ---- aura / rage glow (behind)
    if (f.buff > 0) {
      gB.fillStyle(0xff2020, 0.18 + 0.08 * Math.sin(this.clock * 0.4));
      gB.fillEllipse(hip.x, hip.y - 30, 150 * b, 250 * H);
    }
    if (body.aura) {
      gB.fillStyle(body.aura, 0.08 + 0.04 * Math.sin(this.clock * 0.15));
      gB.fillEllipse(hip.x, hip.y - 20, 130 * b, 230 * H);
    }

    const limb = (g: Phaser.GameObjects.Graphics, a: { x: number; y: number }, c: { x: number; y: number }, w: number, color: number) => {
      g.lineStyle(w + 4, OUT, 1);
      g.lineBetween(a.x, a.y, c.x, c.y);
      g.fillStyle(OUT, 1);
      g.fillCircle(a.x, a.y, (w + 4) / 2);
      g.fillCircle(c.x, c.y, (w + 4) / 2);
      g.lineStyle(w, color, 1);
      g.lineBetween(a.x, a.y, c.x, c.y);
      g.fillStyle(color, 1);
      g.fillCircle(a.x, a.y, w / 2);
      g.fillCircle(c.x, c.y, w / 2);
    };

    const leg = (g: Phaser.GameObjects.Graphics, side: -1 | 1, foot: V2, dark: number) => {
      const h0 = at(hip, side * 9 * b, 0);
      const k = ik(h0.x, h0.y, foot[0], foot[1] - p.lift, 50 * H, 48 * H);
      const pc = C(shade(body.pants, dark));
      limb(g, h0, { x: k.kx, y: k.ky }, 19 * b, pc);
      limb(g, { x: k.kx, y: k.ky }, { x: k.fx, y: k.fy }, 16 * b, pc);
      // boot
      const bc = C(shade(body.boots, dark));
      g.fillStyle(OUT, 1);
      g.fillRoundedRect(k.fx - 11, k.fy - 9, 34 * Math.min(1.2, b), 15, 5);
      g.fillStyle(bc, 1);
      g.fillRoundedRect(k.fx - 9, k.fy - 7, 30 * Math.min(1.2, b), 11, 4);
      if (body.pattern === 'money') this.bill(g, (h0.x + k.kx) / 2, (h0.y + k.ky) / 2, C, dark);
      return k;
    };

    const arm = (g: Phaser.GameObjects.Graphics, side: -1 | 1, a: V2, dark: number) => {
      const s0 = at(sh, side * 12 * b, -4);
      const a1 = p.lean + a[0];
      const el = { x: s0.x + Math.sin(a1) * 36 * H, y: s0.y + Math.cos(a1) * 36 * H };
      const a2 = a1 + a[1];
      const hd = { x: el.x + Math.sin(a2) * 34 * H, y: el.y + Math.cos(a2) * 34 * H };
      const upperC = body.sleeves === 'none' ? body.skin : body.top;
      const foreC = body.sleeves === 'long' ? body.top : body.skin;
      limb(g, s0, el, 15 * b, C(shade(upperC, dark)));
      limb(g, el, hd, 13 * b, C(shade(foreC, dark)));
      if (body.extras?.includes('bracers')) {
        const m = { x: el.x + (hd.x - el.x) * 0.55, y: el.y + (hd.y - el.y) * 0.55 };
        limb(g, m, { x: el.x + (hd.x - el.x) * 0.85, y: el.y + (hd.y - el.y) * 0.85 }, 15 * b, C(shade(body.accent, dark)));
      }
      if (body.extras?.includes('watch') && side === 1) {
        const w = { x: el.x + (hd.x - el.x) * 0.82, y: el.y + (hd.y - el.y) * 0.82 };
        g.fillStyle(OUT, 1); g.fillCircle(w.x, w.y, 8);
        g.fillStyle(C(0xe8b84a), 1); g.fillCircle(w.x, w.y, 6);
        g.fillStyle(C(0x1a1410), 1); g.fillCircle(w.x, w.y, 3);
      }
      if (body.pattern === 'money' && body.sleeves === 'long') this.bill(g, (s0.x + el.x) / 2, (s0.y + el.y) / 2, C, dark);
      // fist
      g.fillStyle(OUT, 1);
      g.fillCircle(hd.x, hd.y, 10 * b);
      g.fillStyle(C(shade(body.gloves, dark)), 1);
      g.fillCircle(hd.x, hd.y, 8 * b);
      if (body.aura && side === 1) {
        g.fillStyle(body.aura, 0.35);
        g.fillCircle(hd.x, hd.y, 14 * b);
      }
      return hd;
    };

    // ---- back layer: cape, back arm, back leg
    if (body.cape !== undefined && body.extras?.includes('cape')) {
      const sway = Math.sin(this.clock * 0.07) * 6 - Math.min(20, Math.abs(f.vx) * 2.5);
      const c1 = at(sh, -22 * b, 4);
      const c2 = at(sh, 8 * b, 4);
      gB.fillStyle(OUT, 1);
      gB.fillPoints([
        new Phaser.Geom.Point(c1.x - 2, c1.y - 2), new Phaser.Geom.Point(c2.x + 2, c2.y - 2),
        new Phaser.Geom.Point(hip.x - 18 + sway, -14 + p.lift * 0), new Phaser.Geom.Point(hip.x - 66 + sway * 1.6, -24),
      ], true);
      gB.fillStyle(C(body.cape), 1);
      gB.fillPoints([
        new Phaser.Geom.Point(c1.x, c1.y), new Phaser.Geom.Point(c2.x, c2.y),
        new Phaser.Geom.Point(hip.x - 20 + sway, -17), new Phaser.Geom.Point(hip.x - 62 + sway * 1.6, -27),
      ], true);
    }
    arm(gB, -1, p.a1, -0.3);
    leg(gB, -1, p.f1, -0.3);

    // ---- body layer: front leg, torso, extras
    leg(gM, 1, p.f2, 0);
    const torsoC = body.extras?.includes('jacket') ? body.accent : body.top;
    const hl = at(hip, -18 * b, -4), hr = at(hip, 17 * b, -4), sl = at(sh, -24 * b, 0), sr = at(sh, 21 * b, 0);
    const poly = (g: Phaser.GameObjects.Graphics, pts: { x: number; y: number }[], color: number, outline = true) => {
      if (outline) { g.lineStyle(4, OUT, 1); g.strokePoints(pts.map((q) => new Phaser.Geom.Point(q.x, q.y)), true); }
      g.fillStyle(color, 1);
      g.fillPoints(pts.map((q) => new Phaser.Geom.Point(q.x, q.y)), true);
    };
    // pants block
    poly(gM, [at(hip, -19 * b, 6), at(hip, 18 * b, 6), at(hip, 20 * b, -14), at(hip, -21 * b, -14)], C(body.pants));
    if (body.extras?.includes('robe')) {
      poly(gM, [at(hip, -22 * b, 4), at(hip, 20 * b, 4), at(hip, 30 * b, -44 * H), at(hip, -32 * b, -44 * H)], C(shade(body.top, -0.15)));
    }
    poly(gM, [hl, hr, sr, sl], C(torsoC));
    if (body.top === body.skin && body.sleeves === 'none') {
      gM.lineStyle(2, C(shade(body.skin, -0.3)), 0.8);
      const m1 = at(sh, -12 * b, -20), m2 = at(sh, 0, -24), m3 = at(sh, 12 * b, -20);
      gM.lineBetween(m1.x, m1.y, m2.x, m2.y);
      gM.lineBetween(m2.x, m2.y, m3.x, m3.y);
    }
    if (body.extras?.includes('jacket')) {
      poly(gM, [at(sh, -8, 0), at(sh, 7, 0), at(hip, 6, -4), at(hip, -6, -4)], C(body.top), false);
    }
    if (body.extras?.includes('collar')) {
      poly(gM, [at(sh, -10, 2), at(sh, 9, 2), at(sh, 0, -18)], C(0xf2efe6), false);
    }
    if (body.extras?.includes('tie')) {
      poly(gM, [at(sh, -3, -4), at(sh, 3, -4), at(sh, 5, -44), at(sh, 0, -52), at(sh, -5, -44)], C(0x24552a), false);
    }
    if (body.pattern === 'money') {
      for (const [u, v] of [[-10, 18], [8, 40], [-6, 56], [10, 14]] as const) {
        const q = at(hip, u * b, v * H);
        this.bill(gM, q.x, q.y, C, 0);
      }
      // gold trim along lapels
      gM.lineStyle(2, C(0xd8b040), 1);
      const l1 = at(sh, -10, 2), l2 = at(hip, -2, 14);
      const r1 = at(sh, 9, 2), r2 = at(hip, 2, 14);
      gM.lineBetween(l1.x, l1.y, l2.x, l2.y);
      gM.lineBetween(r1.x, r1.y, r2.x, r2.y);
    }
    if (body.pattern === 'circuit') {
      gM.lineStyle(2, C(body.accent), 0.9);
      const a = at(hip, -8, 14), bb = at(hip, -8, 40), c = at(hip, 8, 40), d = at(sh, 8, -10);
      gM.lineBetween(a.x, a.y, bb.x, bb.y); gM.lineBetween(bb.x, bb.y, c.x, c.y); gM.lineBetween(c.x, c.y, d.x, d.y);
      gM.fillStyle(C(body.accent), 1); gM.fillCircle(d.x, d.y, 3); gM.fillCircle(a.x, a.y, 3);
    }
    if (body.extras?.includes('chains')) {
      gM.lineStyle(3, C(0x8a8a8a), 1);
      const a = at(sh, -20 * b, -4), c = at(hip, 16 * b, 8);
      gM.lineBetween(a.x, a.y, c.x, c.y);
    }
    // belt / sash
    const bl = at(hip, -19 * b, 0), br = at(hip, 18 * b, 0);
    gM.lineStyle(7, OUT, 1); gM.lineBetween(bl.x, bl.y, br.x, br.y);
    gM.lineStyle(5, C(body.accent), 1); gM.lineBetween(bl.x, bl.y, br.x, br.y);
    if (body.extras?.includes('sash')) {
      const s0 = at(hip, -16 * b, 0);
      const sway = Math.sin(this.clock * 0.1) * 4 - Math.min(12, Math.abs(f.vx) * 2);
      poly(gM, [s0, at(hip, -10 * b, 0), { x: s0.x - 10 + sway, y: s0.y + 34 }, { x: s0.x - 18 + sway, y: s0.y + 30 }], C(body.accent));
    }
    if (body.extras?.includes('skullbelt')) {
      const c = at(hip, 0, 0);
      gM.fillStyle(OUT, 1); gM.fillCircle(c.x, c.y, 9);
      gM.fillStyle(C(0xe8dcc0), 1); gM.fillCircle(c.x, c.y, 7);
      gM.fillStyle(OUT, 1); gM.fillCircle(c.x - 2.5, c.y - 1, 1.8); gM.fillCircle(c.x + 2.5, c.y - 1, 1.8);
    }
    if (body.armor !== undefined && body.extras?.includes('shoulderpads')) {
      const s = at(sh, -12 * b, -2);
      gM.fillStyle(OUT, 1); gM.fillEllipse(s.x, s.y, 30 * b, 22);
      gM.fillStyle(C(shade(body.armor, -0.25)), 1); gM.fillEllipse(s.x, s.y, 26 * b, 18);
    }
    // neck
    const neck = at(sh, -2, 10);
    limb(gM, at(sh, -2, -2), neck, 14 * b, C(body.skin));

    // ---- head
    const hh = this.head.displayHeight;
    const hc = { x: neck.x + up.x * hh * 0.36, y: neck.y + up.y * hh * 0.36 };
    this.head.setPosition(hc.x, hc.y);
    this.head.setRotation(p.lean * 0.6 + p.head);
    this.headTop = { x: hc.x, y: hc.y - hh * 0.5 };

    // ---- front layer: front arm, front shoulder pad, props
    const hand = arm(gF, 1, p.a2, 0);
    this.hand = hand;
    if (body.armor !== undefined && body.extras?.includes('shoulderpads')) {
      const s = at(sh, 12 * b, -2);
      gF.fillStyle(OUT, 1); gF.fillEllipse(s.x, s.y, 32 * b, 24);
      gF.fillStyle(C(body.armor), 1); gF.fillEllipse(s.x, s.y, 28 * b, 20);
      gF.fillStyle(C(shade(body.armor, 0.35)), 1); gF.fillEllipse(s.x - 3, s.y - 4, 12 * b, 6);
    }
    if (body.extras?.includes('hammer') && f.state === 'special' && specialOf(f).kind === 'slam') {
      const ang = p.lean + p.a2[0] + p.a2[1];
      const dir = { x: Math.sin(ang), y: Math.cos(ang) };
      const end = { x: hand.x + dir.x * 56, y: hand.y + dir.y * 56 };
      gF.lineStyle(9, OUT, 1); gF.lineBetween(hand.x - dir.x * 10, hand.y - dir.y * 10, end.x, end.y);
      gF.lineStyle(6, C(0x6a4a2a), 1); gF.lineBetween(hand.x - dir.x * 10, hand.y - dir.y * 10, end.x, end.y);
      gF.fillStyle(OUT, 1); gF.fillCircle(end.x, end.y, 24);
      gF.fillStyle(C(0xd8a840), 1); gF.fillCircle(end.x, end.y, 21);
      gF.fillStyle(C(0xfff0b0), 1); gF.fillCircle(end.x - 6, end.y - 6, 6);
    }
    if (f.state === 'frozen') {
      gF.fillStyle(0xbff0ff, 0.28);
      gF.fillRoundedRect(-48, -205 * H, 96, 210 * H, 10);
      gF.lineStyle(3, 0xe8fbff, 0.7);
      gF.strokeRoundedRect(-48, -205 * H, 96, 210 * H, 10);
    }
    if (f.state === 'dizzy') {
      for (let i = 0; i < 3; i++) {
        const a = this.clock * 0.12 + (i * Math.PI * 2) / 3;
        const x = this.headTop.x + Math.cos(a) * 30;
        const y = this.headTop.y - 8 + Math.sin(a) * 8;
        gF.fillStyle(0xffe066, 1);
        gF.fillCircle(x, y, 5);
        gF.fillStyle(0xffffff, 1);
        gF.fillCircle(x, y, 2);
      }
    }
  }

  private bill(g: Phaser.GameObjects.Graphics, x: number, y: number, C: (c: number) => number, dark: number) {
    g.fillStyle(C(shade(0x9ccf8a, dark)), 0.85);
    g.fillRect(x - 7, y - 4, 14, 8);
    g.lineStyle(1, C(shade(0x2a4a24, dark)), 1);
    g.strokeRect(x - 7, y - 4, 14, 8);
    g.fillStyle(C(shade(0x3a6a32, dark)), 1);
    g.fillCircle(x, y, 2.2);
  }

  /** World position of a local point (for effects). */
  worldOf(lx: number, ly: number, facing: 1 | -1) {
    const r = this.root;
    const cos = Math.cos(r.rotation), sin = Math.sin(r.rotation);
    const sx = lx * facing * this.scale * this.fx.sx, sy = ly * this.scale * this.fx.sy;
    return { x: r.x + sx * cos - sy * sin, y: r.y + sx * sin + sy * cos };
  }
}
