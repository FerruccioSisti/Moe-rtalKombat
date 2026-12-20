// WebSocket room client + account API (HTTP).
import type { ClientMsg, ServerMsg, RoomView, AccountView, OpponentRecord } from '../shared/protocol';
import type { MatchState } from '../shared/sim/types';

type Handler = (m: ServerMsg) => void;

export class NetClient {
  ws: WebSocket | null = null;
  id = '';
  code = '';
  room: RoomView | null = null;
  account: AccountView | null = null;
  private handlers = new Set<Handler>();
  /** Snapshot jitter buffer (filled by the fight scene). */
  snaps: MatchState[] = [];
  closed = false;
  seq = 0;
  rtt = 0;

  connect(name: string, room?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      this.ws = ws;
      let welcomed = false;
      ws.onopen = () => this.send({ t: 'hello', name, token: account.token ?? undefined, room });
      ws.onmessage = (ev) => {
        let m: ServerMsg;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'welcome') {
          this.id = m.id; this.code = m.code; this.account = m.account; welcomed = true;
          resolve();
          const u = new URL(location.href);
          u.searchParams.set('room', m.code);
          history.replaceState(null, '', u.toString());
        } else if (m.t === 'room') this.room = m.room;
        else if (m.t === 'snap') this.snaps.push(m.st);
        else if (m.t === 'pong') this.rtt = performance.now() - m.c;
        else if (m.t === 'error' && !welcomed) { reject(new Error(m.msg)); }
        this.handlers.forEach((h) => h(m));
      };
      ws.onclose = () => {
        this.closed = true;
        if (!welcomed) reject(new Error('Could not reach the game server.'));
        this.handlers.forEach((h) => h({ t: 'error', msg: 'Disconnected from the server.' }));
      };
      setInterval(() => { if (ws.readyState === 1) this.send({ t: 'ping', c: performance.now() }); }, 2000);
    });
  }

  on(fn: Handler) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  send(m: ClientMsg) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  sendInput(i: number) { this.send({ t: 'input', s: ++this.seq, i }); }
  close() {
    this.closed = true;
    this.ws?.close();
    this.ws = null;
    const u = new URL(location.href);
    u.searchParams.delete('room');
    history.replaceState(null, '', u.toString());
  }
  me() { return this.room?.members.find((m) => m.id === this.id) ?? null; }
  inviteLink() { return `${location.origin}/?room=${this.code}`; }
}

export let net: NetClient | null = null;
export function newNet() { net?.close(); net = new NetClient(); return net; }
export function dropNet() { net?.close(); net = null; }

// ------------------------------------------------------------------ accounts

const TOKEN_KEY = 'moertal-kombat.token';

async function api<T>(path: string, body?: unknown, auth = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth && account.token) headers.Authorization = `Bearer ${account.token}`;
  const r = await fetch(`/api/${path}`, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${r.status})`);
  return data as T;
}

export const account = {
  token: localStorage.getItem(TOKEN_KEY) as string | null,
  user: null as AccountView | null,
  listeners: new Set<() => void>(),

  changed() { this.listeners.forEach((f) => f()); },
  set(token: string | null, user: AccountView | null) {
    this.token = token;
    this.user = user;
    if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY);
    this.changed();
  },
  async restore() {
    if (!this.token) return;
    try { this.user = (await api<{ user: AccountView }>('me')).user; this.changed(); }
    catch { this.set(null, null); }
  },
  async register(username: string, password: string) {
    const r = await api<{ token: string; user: AccountView }>('register', { username, password }, false);
    this.set(r.token, r.user);
  },
  async login(username: string, password: string) {
    const r = await api<{ token: string; user: AccountView }>('login', { username, password }, false);
    this.set(r.token, r.user);
  },
  async logout() {
    try { await api('logout', {}); } catch { /* ignore */ }
    this.set(null, null);
  },
  async records() {
    return api<{ user: AccountView; opponents: OpponentRecord[] }>('records');
  },
};
