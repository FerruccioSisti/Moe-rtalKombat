// Types for the per-fighter config files in this folder.
// Each fighter lives in its own file (01-classic-moe.ts ... 22-zein.ts) so you can
// rename, rebalance or re-crop them without touching game code.

export type SpecialKind =
  | 'projectile' // throws something (fireball, hat, laser, cash...)
  | 'uppercut'   // rising launcher, briefly invincible
  | 'teleport'   // vanish and reappear behind the opponent with a strike
  | 'charge'     // run/fly forward with an attack (optionally armored)
  | 'counter'    // stance: if hit during it, auto-counter (projectiles are shrugged off)
  | 'flurry'     // rapid multi-hit rush
  | 'slam'       // big overhead slam + ground shockwave
  | 'lowblow'    // slow, unblockable low hit with a long stun
  | 'grab'       // command grab + ground pound (unblockable, short range)
  | 'dive'       // hop up then dive down at an angle
  | 'burst'      // explosion around yourself
  | 'rage'       // temporary damage buff (stronger at low health)
  | 'steal';     // short beam: on hit, borrow the opponent's special for one use

export type ProjectileShape =
  | 'fireball' | 'hook' | 'ice' | 'hat' | 'laser' | 'acid' | 'lightning' | 'cash' | 'shockwave' | 'beam';

export type ProjectileEffect = 'none' | 'pull' | 'freeze' | 'stealth' | 'steal';

export interface SpecialConfig {
  kind: SpecialKind;
  /** Name shown on the move list and announced when used. */
  name: string;
  description: string;
  /** Damage in HP points (everyone has 1000 HP x their health multiplier). */
  damage: number;
  /** Frames before it can be used again (60 frames = 1 second). */
  cooldown: number;
  /** Frames before the move comes out. */
  startup?: number;
  // ---- projectile options
  shape?: ProjectileShape;
  speed?: number;
  count?: number;      // >1 = a fan of projectiles
  spread?: number;     // vertical speed difference between fan projectiles
  hits?: number;       // multi-hit projectile
  effect?: ProjectileEffect;
  boomerang?: boolean; // comes back to the thrower
  range?: number;      // lifetime in frames
  // ---- movement options
  speedX?: number;     // charge speed
  duration?: number;   // charge / stance length in frames
  armor?: boolean;     // can't be interrupted by normal hits while charging
  air?: boolean;       // flying kick look
  // ---- buff options
  buffMult?: number;
  lowHpMult?: number;
  buffFrames?: number;
  /** Glow/particle color for the effect (hex). */
  color: number;
}

export type MoetalityKind =
  | 'moon' | 'shatter' | 'burn' | 'squash' | 'zap' | 'melt' | 'tiny' | 'explode' | 'split' | 'credits' | 'cash';

export interface MoetalityConfig {
  name: string;
  kind: MoetalityKind;
  color: number;
  /** Silly line shown under the name. */
  line: string;
}

export type TauntStyle = 'flex' | 'glasses' | 'laugh' | 'point' | 'bow' | 'shrug';

export interface CropRect {
  /** Which reference image to crop from. */
  src: 'select' | 'honorary';
  x: number;
  y: number;
  w: number;
  h: number;
}

export type BodyExtra =
  | 'cape' | 'shoulderpads' | 'sash' | 'hammer' | 'wings' | 'tie' | 'watch' | 'jacket' | 'chains'
  | 'warpaint' | 'robe' | 'bracers' | 'skullbelt' | 'scarf' | 'collar';

export interface BodyStyle {
  skin: number;
  top: number;          // shirt / gi / armor color
  pants: number;
  accent: number;       // belt, trim
  gloves: number;
  boots: number;
  cape?: number;
  armor?: number;       // shoulder pads / plates
  sleeves: 'none' | 'short' | 'long';
  pattern?: 'none' | 'money' | 'stripes' | 'circuit';
  /** Width multiplier (1 = normal, 1.25 = big guy). */
  build: number;
  /** Height multiplier. */
  height?: number;
  /** Head size multiplier. */
  headScale?: number;
  extras?: BodyExtra[];
  /** Colored glow around the fighter (hex) or undefined. */
  aura?: number;
}

export interface FighterStats {
  /** Health multiplier: 1 = 1000 HP. */
  health: number;
  walkSpeed: number;
  jumpPower: number;
  /** Damage multiplier. */
  power: number;
  /** Damage taken is divided by this. */
  defense: number;
  /** Frame-length multiplier for normal attacks (lower = faster). */
  attackSpeed: number;
  /** How many light attacks chain together. */
  comboLength: number;
  /** Heavy guy: normal attacks have super armor against light hits during startup. */
  armor: boolean;
}

export interface FighterConfig {
  id: string;
  /** Display name (shown under the grid tile, in banners and announcer). */
  name: string;
  /** Short flavor subtitle. */
  title: string;
  /** Overrides the label on the grid tile (used for the honourary slot). */
  gridLabel?: string;
  honorary?: boolean;
  bio: string;
  stats: FighterStats;
  special: SpecialConfig;
  moetality: MoetalityConfig;
  taunt: { style: TauntStyle; line: string };
  /** Sound ids from assets/audio/audio-manifest.json. taunt defaults to 'sfx/taunt'. */
  sounds: { special: string; taunt?: string; moetality?: string };
  art: {
    /** Select-grid tile crop. */
    portrait: CropRect;
    /** Head crop for the paper-doll body (drawn inside an ellipse). */
    head: CropRect;
    body: BodyStyle;
  };
}

export const defineFighter = (c: FighterConfig): FighterConfig => c;

/** Default stats; fighter files override what they need. */
export const baseStats: FighterStats = {
  health: 1,
  walkSpeed: 4.2,
  jumpPower: 17,
  power: 1,
  defense: 1,
  attackSpeed: 1,
  comboLength: 3,
  armor: false,
};

// Grid crops in character_select.png (1672 x 941). The tiles in the art are NOT evenly spaced, so
// these are the measured frame-line positions (shared boundary between neighbouring tiles), not a formula.
const GRID = {
  top: { xs: [181, 302, 424, 545, 665, 781, 896, 1010, 1128, 1252, 1371, 1493], top: 611, label: 700 },
  bottom: { xs: [175, 299, 423, 545, 665, 781, 897, 1016, 1131, 1254, 1371], top: 736, label: 835 },
} as const;
/** Pixels trimmed inside each frame line so no frame shows in the crop. */
const INSET = 6;

/** Picture area of a grid tile: inside the frame, above the "MOE" name plate. */
export function tileArea(row: 'top' | 'bottom', i: number) {
  const g = GRID[row];
  const x = g.xs[i] + INSET;
  const y = g.top + 4;
  return { x, y, w: g.xs[i + 1] - INSET - x, h: g.label - y };
}
export const topPortrait = (i: number): CropRect => ({ src: 'select', ...tileArea('top', i) });
export const bottomPortrait = (i: number): CropRect => ({ src: 'select', ...tileArea('bottom', i) });

/**
 * Head crop for the paper doll: centred on the tile, `wFrac` of the tile's width.
 * dx nudges it sideways for faces that sit off-centre in the art.
 */
export function tileHead(row: 'top' | 'bottom', i: number, dx = 0, wFrac = 0.8): CropRect {
  const a = tileArea(row, i);
  const w = Math.min(a.w, Math.round(a.w * wFrac));
  const x = Math.max(a.x, Math.min(a.x + a.w - w, Math.round(a.x + (a.w - w) / 2 + dx)));
  return { src: 'select', x, y: a.y, w, h: a.h };
}
