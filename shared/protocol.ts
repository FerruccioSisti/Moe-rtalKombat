// Messages between browser and server (WebSocket at /ws, JSON).
import type { MatchState } from './sim/types';

export type Role = 'p1' | 'p2' | 'spec';

export interface MemberView {
  id: string;
  name: string;
  role: Role;
  fighter: number;     // cursor / pick
  ready: boolean;
  queue: number;       // place in line for spectators (1 = next), 0 for players
  account: boolean;    // signed in (records are tracked)
  streak: number;      // wins in a row in this room (winner stays on)
}

export interface RoomView {
  code: string;
  phase: 'lobby' | 'fight';
  members: MemberView[];
  /** Head-to-head record of the current P1 vs P2 (only when both are signed in). */
  h2h: { p1Wins: number; p2Wins: number } | null;
}

export interface AccountView {
  username: string;
  wins: number;
  losses: number;
}

export interface OpponentRecord {
  username: string;
  wins: number;    // my wins against them
  losses: number;  // my losses against them
  last: number;    // timestamp of last match
}

export type ClientMsg =
  | { t: 'hello'; name: string; token?: string; room?: string }
  | { t: 'cursor'; fighter: number }
  | { t: 'ready'; fighter: number }
  | { t: 'unready' }
  | { t: 'input'; s: number; i: number }
  | { t: 'ping'; c: number };

export type ServerMsg =
  | { t: 'welcome'; id: string; code: string; account: AccountView | null }
  | { t: 'room'; room: RoomView }
  | { t: 'start'; fids: [number, number]; names: [string, string]; ids: [string, string] }
  | { t: 'snap'; st: MatchState }
  | { t: 'end'; winnerId: string | null; reason: 'ko' | 'forfeit'; record: { winner: AccountView; loser: AccountView; h2h: [number, number] } | null }
  | { t: 'error'; msg: string }
  | { t: 'pong'; c: number };

export const NAME_MAX = 16;
export const ROOM_CODE_LEN = 5;
export const USERNAME_RE = /^[A-Za-z0-9_ -]{3,16}$/;
export const PASSWORD_MIN = 6;
