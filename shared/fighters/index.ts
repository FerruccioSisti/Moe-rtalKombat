// The roster, in grid order (11 top row, then 11 bottom row).
// To add, remove or reorder fighters, edit this list.
import classic from './01-classic-moe';
import hook from './02-hook-moe';
import frosty from './03-frosty-moe';
import hoodie from './04-hoodie-moe';
import hattrick from './05-hat-trick-moe';
import bonehead from './06-bonehead-moe';
import smug from './07-smug-moe';
import combo from './08-combo-moe';
import cyber from './09-cyber-moe';
import king from './10-king-moe';
import wing from './11-wing-moe';
import moviestar from './12-movie-star-moe';
import bald from './13-bald-moe';
import fireball from './14-fireball-moe';
import storm from './15-storm-moe';
import inferno from './16-inferno-moe';
import rage from './17-rage-moe';
import toxic from './18-toxic-moe';
import flying from './19-flying-moe';
import volt from './20-volt-moe';
import copycat from './21-copycat-moe';
import zein from './22-zein-honourary-moe';
import type { FighterConfig } from './types';

export const ROSTER: FighterConfig[] = [
  classic, hook, frosty, hoodie, hattrick, bonehead, smug, combo, cyber, king, wing,
  moviestar, bald, fireball, storm, inferno, rage, toxic, flying, volt, copycat, zein,
];

export const GRID_COLS = 11;
export const DEFAULT_P1 = 0;  // Classic Moe
export const DEFAULT_P2 = 11; // Movie Star Moe

export * from './types';
