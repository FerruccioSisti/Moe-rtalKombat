// Online integration test: real server on a random port + 3 scripted WebSocket clients.
// Checks: room create/join, spectator queue, server-driven match to the end, winner-stays-on
// rotation, accounts + head-to-head records, forfeit on disconnect.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createGameServer } from '../server/index';
import type { ServerMsg, RoomView } from '../shared/protocol';
import { IN, packInput } from '../shared/constants';

let failures = 0;
const ok = (c: unknown, msg: string) => { if (!c) { failures++; console.error('FAIL:', msg); } else console.log('ok  -', msg); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Bot {
  ws!: WebSocket;
  id = '';
  code = '';
  room: RoomView | null = null;
  starts = 0;
  ends: Extract<ServerMsg, { t: 'end' }>[] = [];
  snaps = 0;
  lastPhase = '';
  sounds = new Set<string>();
  constructor(public name: string, public port: number) {}
  connect(room?: string, token?: string) {
    return new Promise<void>((res, rej) => {
      this.ws = new WebSocket(`ws://localhost:${this.port}/ws`);
      this.ws.on('open', () => this.send({ t: 'hello', name: this.name, room, token }));
      this.ws.on('message', (d) => {
        const m = JSON.parse(String(d)) as ServerMsg;
        if (m.t === 'welcome') { this.id = m.id; this.code = m.code; res(); }
        if (m.t === 'room') this.room = m.room;
        if (m.t === 'start') this.starts++;
        if (m.t === 'end') this.ends.push(m);
        if (m.t === 'snap') { this.snaps++; this.lastPhase = m.st.phase; for (const e of m.st.events) this.sounds.add(e.k); }
        if (m.t === 'error') rej(new Error(m.msg));
      });
    });
  }
  send(m: object) { this.ws.send(JSON.stringify(m)); }
  role() { return this.room?.members.find((x) => x.id === this.id)?.role; }
}

async function api(port: number, route: string, body?: object, token?: string) {
  const r = await fetch(`http://localhost:${port}/api/${route}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json() };
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moertal-test-'));
  const srv = await createGameServer({ port: 0, dataDir, staticDir: null, quiet: true });
  const port = srv.port;

  // ---- accounts
  const reg1 = await api(port, 'register', { username: 'MoeOne', password: 'hunter22' });
  ok(reg1.status === 200 && reg1.body.token, 'register MoeOne');
  const reg2 = await api(port, 'register', { username: 'MoeTwo', password: 'hunter22' });
  ok(reg2.status === 200, 'register MoeTwo');
  ok((await api(port, 'register', { username: 'moeone', password: 'whatever1' })).status === 400, 'duplicate username rejected (case-insensitive)');
  ok((await api(port, 'login', { username: 'MoeOne', password: 'wrongpass' })).status === 400, 'wrong password rejected');
  const login = await api(port, 'login', { username: 'moeone', password: 'hunter22' });
  ok(login.status === 200 && login.body.user.username === 'MoeOne', 'login works');
  ok((await api(port, 'me', undefined, reg1.body.token)).body.user.username === 'MoeOne', '/api/me with token');
  ok((await api(port, 'me')).status === 401, '/api/me without token is 401');

  // ---- room
  const a = new Bot('Alice', port), b = new Bot('Bob', port), c = new Bot('Carol', port);
  await a.connect(undefined, reg1.body.token);
  ok(/^[A-Z0-9]{5}$/.test(a.code), `room created (${a.code})`);
  await b.connect(a.code, reg2.body.token);
  await c.connect(a.code);
  await sleep(100);
  ok(a.role() === 'p1' && b.role() === 'p2' && c.role() === 'spec', 'roles: p1, p2, spectator');
  ok(c.room?.members.find((m) => m.id === c.id)?.queue === 1, 'spectator is #1 in line');
  ok(a.room?.members.find((m) => m.id === a.id)?.name === 'MoeOne', 'signed-in player uses account name');
  ok(a.room?.h2h?.p1Wins === 0, 'head-to-head shown for two signed-in players');

  a.send({ t: 'ready', fighter: 21 });
  b.send({ t: 'ready', fighter: 0 });
  await sleep(200);
  ok(a.starts === 1 && b.starts === 1 && c.starts === 1, 'match start broadcast to players and spectator');

  // Alice plays: walk in and mash; Bob does nothing. Inputs go at ~60 Hz.
  let t = 0;
  const timer = setInterval(() => {
    t++;
    const pressed = t % 10 === 0 ? IN.LIGHT : t % 37 === 0 ? IN.HEAVY : 0;
    a.send({ t: 'input', s: t, i: packInput(IN.RIGHT, pressed) });
    // during the finish window hold down + special
    if (a.lastPhase === 'finish') a.send({ t: 'input', s: t, i: packInput(IN.DOWN, t % 20 === 0 ? IN.SPECIAL : 0) });
    b.send({ t: 'input', s: t, i: 0 });
  }, 16);
  const deadline = Date.now() + 120_000;
  while (!a.ends.length && Date.now() < deadline) await sleep(100);
  clearInterval(timer);
  ok(a.ends.length === 1, `match ended (${a.snaps} snapshots received)`);
  ok(a.ends[0]?.winnerId === a.id, 'Alice (P1) won');
  ok(c.snaps > 100 && Math.abs(c.snaps - a.snaps) < 30, 'spectator received the same snapshot stream');
  ok(['hit', 'whoosh', 'announce'].every((k) => c.sounds.has(k)), 'game events (for sounds) reach spectators');
  ok(a.sounds.has('moetality'), 'Moetality landed online');
  ok(a.ends[0]?.record?.h2h[0] === 1 && a.ends[0]?.record?.h2h[1] === 0, 'head-to-head recorded 1-0');
  await sleep(150);
  ok(a.role() === 'p1' && c.role() === 'p2' && b.role() === 'spec', 'winner stays on, spectator steps in, loser to the back of the line');

  const rec = await api(port, 'records', undefined, reg1.body.token);
  ok(rec.body.user.wins === 1 && rec.body.opponents[0]?.username === 'MoeTwo' && rec.body.opponents[0]?.wins === 1, 'records API: MoeOne 1-0 vs MoeTwo');
  const rec2 = await api(port, 'records', undefined, reg2.body.token);
  ok(rec2.body.user.losses === 1, 'records API: MoeTwo has 1 loss');

  // ---- forfeit: start Alice vs Carol, then Carol disconnects
  a.send({ t: 'ready', fighter: 3 });
  c.send({ t: 'ready', fighter: 5 });
  await sleep(300);
  ok(a.starts === 2, 'second match started');
  c.ws.close();
  await sleep(300);
  ok(a.ends.length === 2 && a.ends[1].reason === 'forfeit' && a.ends[1].winnerId === a.id, 'disconnect = forfeit win');
  await sleep(100);
  ok(a.role() === 'p1' && b.role() === 'p2', 'Bob back in as challenger');

  a.ws.close(); b.ws.close();
  await sleep(100);
  ok(srv.rooms.rooms.size === 0, 'empty room cleaned up');
  await srv.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
  if (failures) { console.error(`${failures} failure(s)`); process.exit(1); }
  console.log('NET TEST PASSED');
  process.exit(0);
}

void main();
