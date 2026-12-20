// The shared core moveset. Every fighter has these; stats scale speed and damage.

export interface HitBox { x: number; y: number; w: number; h: number }

export interface MoveData {
  startup: number;
  active: number;
  recovery: number;
  dmg: number;
  hitstun: number;
  blockstun: number;
  kb: number;          // knockback speed
  launch?: number;     // upward speed on hit (launches into knockdown)
  knockdown?: boolean;
  unblockable?: boolean;
  hit: HitBox;         // relative to feet, x forward
  hitstop: number;
  big?: boolean;       // screen shake + heavy sound
  air?: boolean;
  step?: number;       // forward step speed during startup
  crouch?: boolean;
  kick?: boolean;
}

export const MOVES: Record<string, MoveData> = {
  jab:      { startup: 4, active: 3, recovery: 7,  dmg: 40, hitstun: 15, blockstun: 9,  kb: 3,   hit: { x: 20, y: -175, w: 78, h: 34 }, hitstop: 3 },
  kick:     { startup: 9, active: 4, recovery: 15, dmg: 85, hitstun: 22, blockstun: 13, kb: 9,   hit: { x: 20, y: -130, w: 105, h: 44 }, hitstop: 7, big: true, step: 1.5, kick: true },
  clow:     { startup: 4, active: 3, recovery: 7,  dmg: 32, hitstun: 14, blockstun: 8,  kb: 2.5, hit: { x: 20, y: -80, w: 82, h: 32 }, hitstop: 3, crouch: true },
  sweep:    { startup: 9, active: 5, recovery: 18, dmg: 70, hitstun: 30, blockstun: 12, kb: 4,   hit: { x: 10, y: -34, w: 118, h: 34 }, hitstop: 6, big: true, knockdown: true, crouch: true, kick: true },
  ajab:     { startup: 4, active: 9, recovery: 4,  dmg: 45, hitstun: 16, blockstun: 9,  kb: 3,   hit: { x: 10, y: -150, w: 74, h: 50 }, hitstop: 4, air: true },
  akick:    { startup: 6, active: 11, recovery: 4, dmg: 80, hitstun: 20, blockstun: 12, kb: 7,   hit: { x: 0, y: -110, w: 96, h: 60 }, hitstop: 7, big: true, air: true, kick: true },
  // used by teleport special
  tpkick:   { startup: 6, active: 5, recovery: 16, dmg: 80, hitstun: 24, blockstun: 12, kb: 9,   hit: { x: 10, y: -150, w: 100, h: 60 }, hitstop: 8, big: true, kick: true },
};

/** Hurtbox height for a fighter in a given posture. */
export const HURT_W = 62;
export const STAND_H = 190;
export const CROUCH_H = 120;
export const LYING_H = 40;
