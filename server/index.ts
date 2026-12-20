// MOERTAL KOMBAT server: static files (built game), account API and the room WebSocket, all on one port.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { AccountStore } from './accounts';
import { RoomManager, Room, cleanName } from './rooms';
import { voiceIndex, AUDIO_MIME } from './audioIndex';
import type { ClientMsg } from '../shared/protocol';

export interface ServerOptions { port: number; dataDir: string; staticDir: string | null; quiet?: boolean }

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon',
  ...AUDIO_MIME,
};

export function createGameServer(opts: ServerOptions) {
  const store = new AccountStore(opts.dataDir);
  const rooms = new RoomManager(store);
  rooms.start();
  const log = (...a: unknown[]) => { if (!opts.quiet) console.log(...a); };

  const json = (res: http.ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const readBody = (req: http.IncomingMessage) => new Promise<Record<string, unknown>>((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 10_000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
  });
  const tokenOf = (req: http.IncomingMessage) => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '') || null;
  const ipOf = (req: http.IncomingMessage) => String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();

  async function handleApi(req: http.IncomingMessage, res: http.ServerResponse, route: string) {
    try {
      if (req.method === 'POST' && (route === 'register' || route === 'login')) {
        if (store.rateLimited(ipOf(req))) return json(res, 429, { error: 'Too many attempts. Wait a minute and try again.' });
        const b = await readBody(req);
        const r = route === 'register' ? store.register(String(b.username), String(b.password)) : store.login(String(b.username), String(b.password));
        return json(res, 200, r);
      }
      const key = store.resolve(tokenOf(req));
      if (route === 'me' && req.method === 'GET') return key ? json(res, 200, { user: store.view(key) }) : json(res, 401, { error: 'Not signed in.' });
      if (route === 'records' && req.method === 'GET') return key ? json(res, 200, store.records(key)) : json(res, 401, { error: 'Not signed in.' });
      if (route === 'logout' && req.method === 'POST') { const t = tokenOf(req); if (t) store.logout(t); return json(res, 200, { ok: true }); }
      return json(res, 404, { error: 'Not found.' });
    } catch (e) {
      return json(res, 400, { error: (e as Error).message });
    }
  }

  function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, url: string) {
    if (!opts.staticDir) { res.writeHead(404); res.end('Run "npm run build" first, or use "npm run dev".'); return; }
    if (url === '/audio/voice-index.json') return json(res, 200, voiceIndex(path.join(opts.staticDir, 'audio')));
    let file = path.join(opts.staticDir, path.normalize(url).replace(/^([/\\])+/, ''));
    if (!file.startsWith(opts.staticDir)) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(opts.staticDir, 'index.html');
    const ext = path.extname(file);
    const immutable = url.startsWith('/assets/') && /-[A-Za-z0-9_-]{8,}\./.test(url);
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    });
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (url === '/healthz') { res.writeHead(200); res.end('ok'); return; }
    if (url.startsWith('/api/')) { void handleApi(req, res, url.slice(5)); return; }
    serveStatic(req, res, url);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    if ((req.url ?? '').split('?')[0] !== '/ws') { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws: WebSocket) => {
    let room: Room | null = null;
    let memberId = '';
    let budget = 200; // messages per second
    const refill = setInterval(() => { budget = 200; }, 1000);
    const alive = { ok: true };
    const ping = setInterval(() => { if (!alive.ok) { ws.terminate(); return; } alive.ok = false; ws.ping(); }, 15000);
    ws.on('pong', () => { alive.ok = true; });

    ws.on('message', (raw) => {
      if (--budget < 0) return;
      let msg: ClientMsg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hello') {
        if (room) return;
        const acct = store.resolve(msg.token);
        const name = acct ? store.view(acct).username : cleanName(msg.name);
        room = rooms.get(typeof msg.room === 'string' ? msg.room : undefined);
        const m = room.join(ws, name, acct);
        if (!m) { ws.send(JSON.stringify({ t: 'error', msg: 'That room is full.' })); ws.close(); room = null; return; }
        memberId = m.id;
        log(`[room ${room.code}] ${name} joined (${room.members.size} in room)`);
        return;
      }
      room?.onMessage(memberId, msg);
    });
    ws.on('close', () => {
      clearInterval(refill);
      clearInterval(ping);
      if (room) { log(`[room ${room.code}] member left`); room.leave(memberId); }
    });
  });

  return new Promise<{ close: () => Promise<void>; port: number; rooms: RoomManager }>((resolve) => {
    server.listen(opts.port, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : opts.port;
      resolve({
        port,
        rooms,
        close: () => new Promise((r) => { store.flush(); wss.clients.forEach((c) => c.terminate()); server.close(() => r()); }),
      });
    });
  });
}
