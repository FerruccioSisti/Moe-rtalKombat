// Global tuning for the match simulation. Shared by the browser and the server.

export const TICK_RATE = 60;
export const TICK_MS = 1000 / TICK_RATE;

export const STAGE_W = 1280;
export const STAGE_H = 720;
export const FLOOR_Y = 612;
export const WALL_L = 70;
export const WALL_R = STAGE_W - 70;

export const ROUND_SECONDS = 99;
export const ROUNDS_TO_WIN = 2;
export const MAX_HP = 1000;

export const GRAVITY = 0.95;
export const INTRO_FRAMES = 120;       // "ROUND 1" ... "FIGHT!"
export const ROUND_END_FRAMES = 170;   // "<NAME> WINS" between rounds
export const FINISH_FRAMES = 330;      // window to input the Moetality
export const MOETALITY_FRAMES = 300;   // length of the finisher show
export const MATCH_END_FRAMES = 230;   // final "<NAME> WINS"

export const CHIP_DAMAGE = 0.12;       // fraction of damage taken through block
export const INPUT_BUFFER_FRAMES = 8;  // how long a press is remembered

// ---- Input bits ---------------------------------------------------------
export const IN = {
  LEFT: 1,
  RIGHT: 2,
  UP: 4,
  DOWN: 8,
  LIGHT: 16,
  HEAVY: 32,
  BLOCK: 64,
  SPECIAL: 128,
  TAUNT: 256,
} as const;
export const PRESS_SHIFT = 9;
export const HELD_MASK = (1 << PRESS_SHIFT) - 1;

/** One frame of input: held buttons in the low bits, freshly pressed buttons in the high bits. */
export function packInput(held: number, pressed: number): number {
  return (held & HELD_MASK) | ((pressed & HELD_MASK) << PRESS_SHIFT);
}
export const heldOf = (i: number) => i & HELD_MASK;
export const pressedOf = (i: number) => (i >> PRESS_SHIFT) & HELD_MASK;
