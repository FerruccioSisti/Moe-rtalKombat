// Minimal accounts: username + password (scrypt-hashed), session tokens, and W/L records,
// including head-to-head records between every pair of signed-in opponents.
// Stored in one JSON file: $DATA_DIR/moertal-data.json (default ./data).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { USERNAME_RE, PASSWORD_MIN, type AccountView, type OpponentRecord } from '../shared/protocol';

interface User { username: string; salt: string; hash: string; wins: number; losses: number; created: number }
interface Session { user: string; created: number; lastSeen: number }
interface H2H { a: string; b: string; aWins: number; bWins: number; last: number }
interface Data { users: Record<string, User>; sessions: Record<string, Session>; h2h: Record<string, H2H> }

const SESSION_DAYS = 180;

export class AccountStore {
  private file: string;
  private data: Data = { users: {}, sessions: {}, h2h: {} };
  private saveTimer: NodeJS.Timeout | null = null;
  private attempts = new Map<string, number[]>();

  constructor(dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'moertal-data.json');
    try {
      if (fs.existsSync(this.file)) this.data = { users: {}, sessions: {}, h2h: {}, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
    } catch (e) {
      console.error('[accounts] could not read data file, starting fresh:', (e as Error).message);
    }
    const cutoff = Date.now() - SESSION_DAYS * 864e5;
    for (const [k, s] of Object.entries(this.data.sessions)) if (s.lastSeen < cutoff) delete this.data.sessions[k];
  }

  private save() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
    }, 250);
  }
  flush() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    fs.writeFileSync(this.file, JSON.stringify(this.data));
  }

  /** Basic brute-force protection: 10 attempts per minute per IP. */
  rateLimited(ip: string): boolean {
    const now = Date.now();
    const list = (this.attempts.get(ip) ?? []).filter((t) => now - t < 60_000);
    list.push(now);
    this.attempts.set(ip, list);
    return list.length > 10;
  }

  private static hash(password: string, salt: string) {
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }
  private static tokenKey(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
  private newSession(key: string) {
    const token = crypto.randomBytes(32).toString('base64url');
    this.data.sessions[AccountStore.tokenKey(token)] = { user: key, created: Date.now(), lastSeen: Date.now() };
    this.save();
    return token;
  }
  view(key: string): AccountView {
    const u = this.data.users[key];
    return { username: u.username, wins: u.wins, losses: u.losses };
  }

  register(username: string, password: string): { token: string; user: AccountView } {
    username = String(username ?? '').trim();
    password = String(password ?? '');
    if (!USERNAME_RE.test(username)) throw new Error('Username must be 3-16 letters, numbers, spaces, - or _.');
    if (password.length < PASSWORD_MIN) throw new Error(`Password must be at least ${PASSWORD_MIN} characters.`);
    if (password.length > 200) throw new Error('Password is too long.');
    const key = username.toLowerCase();
    if (this.data.users[key]) throw new Error('That username is taken.');
    const salt = crypto.randomBytes(16).toString('hex');
    this.data.users[key] = { username, salt, hash: AccountStore.hash(password, salt), wins: 0, losses: 0, created: Date.now() };
    return { token: this.newSession(key), user: this.view(key) };
  }

  login(username: string, password: string): { token: string; user: AccountView } {
    const key = String(username ?? '').trim().toLowerCase();
    const u = this.data.users[key];
    const fail = new Error('Wrong username or password.');
    if (!u) { AccountStore.hash(String(password ?? ''), 'x'.repeat(32)); throw fail; }
    const h = Buffer.from(AccountStore.hash(String(password ?? ''), u.salt), 'hex');
    if (!crypto.timingSafeEqual(h, Buffer.from(u.hash, 'hex'))) throw fail;
    return { token: this.newSession(key), user: this.view(key) };
  }

  /** Account key for a session token, or null. */
  resolve(token: string | undefined | null): string | null {
    if (!token || typeof token !== 'string' || token.length > 100) return null;
    const s = this.data.sessions[AccountStore.tokenKey(token)];
    if (!s || !this.data.users[s.user]) return null;
    s.lastSeen = Date.now();
    return s.user;
  }

  logout(token: string) {
    delete this.data.sessions[AccountStore.tokenKey(token)];
    this.save();
  }

  private pairKey(a: string, b: string) { return a < b ? `${a}|${b}` : `${b}|${a}`; }

  /** [a's wins vs b, b's wins vs a] */
  headToHead(a: string, b: string): [number, number] {
    const r = this.data.h2h[this.pairKey(a, b)];
    if (!r) return [0, 0];
    return r.a === a ? [r.aWins, r.bWins] : [r.bWins, r.aWins];
  }

  recordMatch(winner: string, loser: string) {
    if (winner === loser || !this.data.users[winner] || !this.data.users[loser]) return null;
    this.data.users[winner].wins++;
    this.data.users[loser].losses++;
    const k = this.pairKey(winner, loser);
    const r = this.data.h2h[k] ?? { a: k.split('|')[0], b: k.split('|')[1], aWins: 0, bWins: 0, last: 0 };
    if (r.a === winner) r.aWins++; else r.bWins++;
    r.last = Date.now();
    this.data.h2h[k] = r;
    this.save();
    return { winner: this.view(winner), loser: this.view(loser), h2h: this.headToHead(winner, loser) };
  }

  records(key: string): { user: AccountView; opponents: OpponentRecord[] } {
    const opponents: OpponentRecord[] = [];
    for (const r of Object.values(this.data.h2h)) {
      if (r.a !== key && r.b !== key) continue;
      const other = r.a === key ? r.b : r.a;
      const u = this.data.users[other];
      if (!u) continue;
      opponents.push({ username: u.username, wins: r.a === key ? r.aWins : r.bWins, losses: r.a === key ? r.bWins : r.aWins, last: r.last });
    }
    opponents.sort((x, y) => y.last - x.last);
    return { user: this.view(key), opponents };
  }
}
