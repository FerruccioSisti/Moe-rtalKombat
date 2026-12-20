import type { ProjectileShape, ProjectileEffect } from '../fighters/types';

export type FState =
  | 'idle' | 'walk' | 'crouch' | 'jump' | 'block'
  | 'attack' | 'special'
  | 'hitstun' | 'blockstun' | 'launched' | 'knockdown' | 'getup'
  | 'frozen' | 'grabbed' | 'taunt'
  | 'ko' | 'dizzy' | 'victory';

export interface FighterState {
  idx: 0 | 1;
  fid: number;          // roster index
  x: number;
  y: number;            // feet position (FLOOR_Y when grounded)
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  state: FState;
  t: number;            // frames spent in current state
  move: string;         // current normal move id ('' if none)
  moveHit: boolean;     // current attack already connected (hit or blocked)
  chain: number;        // light attacks chained so far
  stun: number;         // remaining hitstun / blockstun / knockdown frames
  crouching: boolean;   // crouch flag (for block / crouch attacks)
  airAttack: boolean;   // already used an air attack this jump
  cooldown: number;     // special cooldown
  frozen: number;
  invisible: number;
  buff: number;
  buffMult: number;
  invuln: number;
  stolen: number;       // roster index of a borrowed special (-1 = none)
  specialLock: number;  // frames our special is locked (it was stolen)
  sp: number;           // per-special scratch value
  sp2: number;
  combo: number;        // hits landed in current combo (attacker side)
  held: number;         // held input bits this frame
  buf: number;          // buffered presses
  bufT: number;
  hitFlash: number;
  wins: number;
  spFid: number;        // whose special is running (differs after a steal)
  juggle: number;       // juggle hits taken while airborne
}

export interface Projectile {
  id: number;
  owner: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  shape: ProjectileShape;
  effect: ProjectileEffect;
  color: number;
  dmg: number;
  hits: number;
  hitCd: number;
  ttl: number;
  age: number;
  w: number;
  h: number;
  boomerang: boolean;
  returning: boolean;
  gravity: number;
}

export type Phase = 'intro' | 'fight' | 'roundEnd' | 'finish' | 'moetality' | 'matchEnd';

export type GameEvent =
  | { k: 'hit'; x: number; y: number; big: boolean; by: number; dmg: number; kick: boolean; crit: boolean }
  | { k: 'block'; x: number; y: number; by: number }
  | { k: 'whoosh'; who: number; heavy: boolean }
  | { k: 'jump'; who: number }
  | { k: 'land'; who: number }
  | { k: 'announce'; text: string; sub?: string; style?: 'round' | 'fight' | 'win' | 'moetality' | 'finish' | 'info' | 'ko' | 'time' | 'perfect' | 'window' }
  | { k: 'ko'; who: number; final: boolean }
  | { k: 'special'; who: number; fid: number; name: string }
  | { k: 'projectile'; who: number; shape: ProjectileShape }
  | { k: 'combo'; who: number; n: number }
  | { k: 'taunt'; who: number }
  | { k: 'shake'; amt: number }
  | { k: 'counter'; who: number }
  | { k: 'freeze'; who: number }
  | { k: 'steal'; who: number; fid: number }
  | { k: 'pull'; who: number }
  | { k: 'clash'; x: number; y: number }
  | { k: 'grab'; who: number }
  | { k: 'slam'; who: number; x: number }
  | { k: 'burst'; who: number; x: number; y: number; color: number }
  | { k: 'rage'; who: number }
  | { k: 'ouch'; who: number }
  | { k: 'moetality'; who: number; fid: number };

export interface MatchState {
  tick: number;
  phase: Phase;
  phaseT: number;
  round: number;
  timer: number;          // frames remaining in round
  fighters: [FighterState, FighterState];
  names: [string, string];
  projs: Projectile[];
  nextId: number;
  hitstop: number;
  slowmo: number;          // frames of half-speed playback left (KO slow-mo)
  perfect: boolean;        // round winner took no damage
  events: GameEvent[];
  roundWinner: -1 | 0 | 1 | 2; // 2 = draw
  matchWinner: -1 | 0 | 1;
  moetality: boolean;
  over: boolean;
  rng: number;
}
