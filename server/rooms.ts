// Rooms: two players + a queue of spectators (winner stays on). The server owns the match:
// it steps the shared simulation at 60 Hz and clients only send inputs.
import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import { createMatch, stepMatch } from '../shared/sim/match';
import type { MatchState } from '../shared/sim/types';
import { ROSTER, DEFAULT_P1, DEFAULT_P2 } from '../shared/fighters';
import { heldOf, pressedOf, packInput, TICK_MS } from '../shared/constants';
import type { ClientMsg, ServerMsg, RoomView, MemberView, Role } from '../shared/protocol';
import { NAME_MAX } from '../shared/protocol';
import type { AccountStore } from './accounts';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_MEMBERS = 16;
const MAX_QUEUE = 8;       // buffered input frames per player
const SMOOTH_TARGET = 2;   // keep ~2 frames buffered to absorb jitter

interface Member {
  id: string;
  name: string;
  ws: WebSocket;
  account: string | null;
  fighter: number;
  ready: boolean;
  queuedAt: number;
  streak: number;
  inputs: number[];
  lastHeld: number;
  msgCount: number;
}

export class Room {
  code: string;
  members = new Map<string, Member>();
  p1: string | null = null;
  p2: string | null = null;
  phase: 'lobby' | 'fight' = 'lobby';
  match: MatchState | null = null;
  ids: [string, string] = ['', ''];
  private endingAt = 0;

  constructor(code: string, private store: AccountStore, private onEmpty: (r: Room) => void) { this.code = code; }

  // ---------------------------------------------------------------- membership
  join(ws: WebSocket, name: string, account: string | null): Member | null {
    if (this.members.size >= MAX_MEMBERS) return null;
    const m: Member = {
      id: crypto.randomBytes(6).toString('hex'), name, ws, account, fighter: DEFAULT_P1, ready: false,
      queuedAt: Date.now() + Math.random() * 0.001, streak: 0, inputs: [], lastHeld: 0, msgCount: 0,
    };
    this.members.set(m.id, m);
    this.fillSlots();
    if (this.p2 === m.id && this.p1) {
      const other = this.members.get(this.p1)!;
      m.fighter = other.fighter === DEFAULT_P2 ? DEFAULT_P1 : DEFAULT_P2;
    }
    this.send(m, { t: 'welcome', id: m.id, code: this.code, account: account ? this.store.view(account) : null });
    this.broadcastRoom();
    if (this.phase === 'fight' && this.match) {
      this.send(m, { t: 'start', fids: [this.match.fighters[0].fid, this.match.fighters[1].fid], names: this.names(), ids: this.ids });
    }
    return m;
  }

  leave(id: string) {
    const m = this.members.get(id);
    if (!m) return;
    this.members.delete(id);
    const wasPlayer = id === this.p1 || id === this.p2;
    if (this.phase === 'fight' && wasPlayer && this.match) {
      const winnerSlot = id === this.ids[0] ? 1 : 0;
      this.finishMatch(winnerSlot, 'forfeit');
    }
    if (id === this.p1) this.p1 = null;
    if (id === this.p2) this.p2 = null;
    if (this.members.size === 0) { this.onEmpty(this); return; }
    this.fillSlots();
    this.broadcastRoom();
  }

  private fillSlots() {
    const queue = this.queue();
    if (!this.p1 && queue.length) { this.p1 = queue.shift()!.id; this.members.get(this.p1)!.ready = false; }
    if (!this.p2 && queue.length) { this.p2 = queue.shift()!.id; this.members.get(this.p2)!.ready = false; }
  }

  /** Spectators in line order. */
  private queue(): Member[] {
    return [...this.members.values()].filter((m) => m.id !== this.p1 && m.id !== this.p2).sort((a, b) => a.queuedAt - b.queuedAt);
  }

  private role(m: Member): Role { return m.id === this.p1 ? 'p1' : m.id === this.p2 ? 'p2' : 'spec'; }

  view(): RoomView {
    const q = this.queue();
    const members: MemberView[] = [...this.members.values()].map((m) => ({
      id: m.id, name: m.name, role: this.role(m), fighter: m.fighter, ready: m.ready,
      queue: this.role(m) === 'spec' ? q.indexOf(m) + 1 : 0, account: !!m.account, streak: m.streak,
    }));
    const a = this.p1 ? this.members.get(this.p1) : null;
    const b = this.p2 ? this.members.get(this.p2) : null;
    let h2h: RoomView['h2h'] = null;
    if (a?.account && b?.account && a.account !== b.account) {
      const [x, y] = this.store.headToHead(a.account, b.account);
      h2h = { p1Wins: x, p2Wins: y };
    }
    return { code: this.code, phase: this.phase, members, h2h };
  }

  private names(): [string, string] {
    return [this.members.get(this.ids[0])?.name ?? 'P1', this.members.get(this.ids[1])?.name ?? 'P2'];
  }

  // ---------------------------------------------------------------- messages
  onMessage(id: string, msg: ClientMsg) {
    const m = this.members.get(id);
    if (!m) return;
    const isPlayer = id === this.p1 || id === this.p2;
    switch (msg.t) {
      case 'cursor':
        if (isPlayer && this.phase === 'lobby' && !m.ready && validFighter(msg.fighter)) { m.fighter = msg.fighter; this.broadcastRoom(); }
        break;
      case 'ready':
        if (isPlayer && this.phase === 'lobby' && validFighter(msg.fighter)) {
          m.fighter = msg.fighter;
          m.ready = true;
          this.broadcastRoom();
          this.maybeStart();
        }
        break;
      case 'unready':
        if (isPlayer && this.phase === 'lobby') { m.ready = false; this.broadcastRoom(); }
        break;
      case 'input':
        if (this.phase === 'fight' && (id === this.ids[0] || id === this.ids[1]) && Number.isInteger(msg.i)) {
          if (m.inputs.length < 60) m.inputs.push(msg.i & 0x3ffff);
        }
        break;
      case 'ping':
        this.send(m, { t: 'pong', c: Number(msg.c) || 0 });
        break;
    }
  }

  private maybeStart() {
    const a = this.p1 ? this.members.get(this.p1) : null;
    const b = this.p2 ? this.members.get(this.p2) : null;
    if (!a || !b || !a.ready || !b.ready) return;
    this.ids = [a.id, b.id];
    this.match = createMatch(a.fighter, b.fighter);
    a.inputs = []; b.inputs = [];
    a.lastHeld = 0; b.lastHeld = 0;
    this.phase = 'fight';
    this.endingAt = 0;
    this.broadcast({ t: 'start', fids: [a.fighter, b.fighter], names: this.names(), ids: this.ids });
    this.broadcastRoom();
  }

  // ---------------------------------------------------------------- simulation
  /**
   * Light input smoothing: each tick consumes one buffered frame per player. If a player's
   * buffer runs dry we repeat their last held buttons (no new presses). If it grows (a burst
   * after lag), extra frames are merged (keep the latest held buttons, OR the presses)
   * so nothing gets lost and they catch up quickly.
   */
  private takeInput(m: Member | undefined): number {
    if (!m) return 0;
    const q = m.inputs;
    while (q.length > MAX_QUEUE || (q.length > SMOOTH_TARGET + 1)) {
      const a = q.shift()!;
      q[0] = packInput(heldOf(q[0]), pressedOf(a) | pressedOf(q[0]));
    }
    const i = q.shift();
    if (i === undefined) return packInput(m.lastHeld, 0);
    m.lastHeld = heldOf(i);
    return i;
  }

  tick() {
    if (this.phase !== 'fight' || !this.match) return;
    const s = this.match;
    const a = this.members.get(this.ids[0]);
    const b = this.members.get(this.ids[1]);
    stepMatch(s, [this.takeInput(a), this.takeInput(b)]);
    this.broadcast({ t: 'snap', st: s });
    if (s.over && !this.endingAt) {
      this.endingAt = Date.now();
      this.finishMatch(s.matchWinner === 1 ? 1 : 0, 'ko');
    }
  }

  private finishMatch(winnerSlot: 0 | 1, reason: 'ko' | 'forfeit') {
    const winnerId = this.ids[winnerSlot];
    const loserId = this.ids[1 - winnerSlot];
    const W = this.members.get(winnerId);
    const L = this.members.get(loserId);
    let record = null;
    if (W?.account && L?.account) record = this.store.recordMatch(W.account, L.account);
    this.broadcast({ t: 'end', winnerId: W ? winnerId : null, reason, record });
    if (W) { W.streak++; W.ready = false; }
    if (L) { L.streak = 0; L.ready = false; L.queuedAt = Date.now(); }
    // Winner stays on, loser goes to the back of the line.
    if (L) {
      if (this.p1 === loserId) this.p1 = null;
      if (this.p2 === loserId) this.p2 = null;
    }
    this.phase = 'lobby';
    this.match = null;
    this.fillSlots();
    // If nobody else is waiting the loser just gets their slot back (rematch).
    this.broadcastRoom();
  }

  // ---------------------------------------------------------------- send helpers
  private send(m: Member, msg: ServerMsg) {
    if (m.ws.readyState === 1) m.ws.send(JSON.stringify(msg));
  }
  broadcast(msg: ServerMsg) {
    const data = JSON.stringify(msg);
    for (const m of this.members.values()) if (m.ws.readyState === 1) m.ws.send(data);
  }
  broadcastRoom() { this.broadcast({ t: 'room', room: this.view() }); }
}

const validFighter = (f: unknown): f is number => Number.isInteger(f) && (f as number) >= 0 && (f as number) < ROSTER.length;

export function cleanName(raw: unknown): string {
  const s = String(raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, NAME_MAX);
  return s || `Moe Fan ${Math.floor(Math.random() * 900 + 100)}`;
}

export class RoomManager {
  rooms = new Map<string, Room>();
  constructor(private store: AccountStore) {}

  newCode(): string {
    for (;;) {
      let c = '';
      for (let i = 0; i < 5; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
      if (!this.rooms.has(c)) return c;
    }
  }

  /** Get a room by code; links to rooms that no longer exist recreate them with the same code. */
  get(code?: string): Room {
    const c = code && /^[A-Z0-9]{4,8}$/.test(code.toUpperCase()) ? code.toUpperCase() : this.newCode();
    let r = this.rooms.get(c);
    if (!r) {
      r = new Room(c, this.store, (room) => this.rooms.delete(room.code));
      this.rooms.set(c, r);
    }
    return r;
  }

  /** Fixed-step 60 Hz loop shared by every room (catches up after timer drift). */
  start() {
    let next = performance.now();
    const loop = () => {
      const now = performance.now();
      let steps = 0;
      while (now >= next && steps < 5) {
        for (const r of this.rooms.values()) r.tick();
        next += TICK_MS;
        steps++;
      }
      if (now - next > 100) next = now; // way behind (e.g. laptop slept): don't spiral
      setTimeout(loop, Math.max(0, next - performance.now() - 1));
    };
    loop();
  }
}
