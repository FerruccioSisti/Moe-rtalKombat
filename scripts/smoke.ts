// Browser smoke test (needs `npm run build` first): starts the real server, opens the game in
// headless Edge/Chrome, visits every screen, saves screenshots to ./screenshots and fails on console errors.
//   npx tsx scripts/smoke.ts            (set BROWSER=path\to\chrome.exe to use another browser)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer, { type Page, type Browser } from 'puppeteer-core';
import { createGameServer } from '../server/index';

const CANDIDATES = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean) as string[];

const out = path.resolve('screenshots');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors: string[] = [];

async function open(browser: Browser, url: string, tag: string): Promise<Page> {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${tag}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${tag}] ${(e as Error).message}`));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => (window as any).game?.scene?.isActive('Select'), { timeout: 30000 });
  await sleep(600);
  return page;
}
const shot = (p: Page, name: string) => p.screenshot({ path: path.join(out, `${name}.png`) as `${string}.png` });
const start = (p: Page, scene: string, data?: object) => p.evaluate((s, d) => {
  const g = (window as any).game;
  for (const sc of g.scene.getScenes(true)) if (sc.scene.key !== s) g.scene.stop(sc.scene.key);
  g.scene.start(s, d);
}, scene, data ?? {});
const key = async (p: Page, k: string, hold = 60) => { await p.keyboard.down(k as any); await sleep(hold); await p.keyboard.up(k as any); await sleep(80); };

async function main() {
  const exe = CANDIDATES.find((c) => fs.existsSync(c));
  if (!exe) throw new Error('No Chrome/Edge found; set BROWSER=');
  if (!fs.existsSync('dist/index.html')) throw new Error('Run "npm run build" first.');
  fs.mkdirSync(out, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moertal-smoke-'));
  const srv = await createGameServer({ port: 0, dataDir, staticDir: path.resolve('dist'), quiet: true });
  const url = `http://localhost:${srv.port}/`;
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });

  try {
    const p = await open(browser, url, 'p1');
    await shot(p, '01-title-press-any-key');
    await key(p, 'Space');
    await sleep(500);
    await shot(p, '02-title-menu');
    await key(p, 'Enter'); // KOMBAT submenu
    await sleep(300);
    await shot(p, '03-kombat-menu');
    await key(p, 'ArrowDown'); // LOCAL 2 PLAYER
    await key(p, 'Enter');
    await sleep(400);
    await key(p, 'ArrowRight'); await key(p, 'ArrowRight');
    await sleep(300);
    await shot(p, '04-character-select');
    await key(p, 'KeyD'); // P1 cursor right
    await key(p, 'KeyJ'); // P1 locks
    await sleep(200);
    await key(p, 'Numpad1'); // P2 locks
    await sleep(2500);
    const scene = await p.evaluate(() => (window as any).game.scene.getScenes(true).map((s: any) => s.scene.key).join(','));
    console.log('after both lock in:', scene);
    await sleep(1500);
    await shot(p, '05-fight-intro');
    // fight a bit: P1 walks right and attacks
    await p.keyboard.down('KeyD'); await sleep(700); await p.keyboard.up('KeyD');
    for (let i = 0; i < 6; i++) { await key(p, 'KeyJ', 40); await key(p, 'KeyK', 40); }
    await key(p, 'KeyE');
    await sleep(150);
    await shot(p, '06-fight-action');

    await start(p, 'Fight', { mode: 'practice', fids: [21, 9] });
    await sleep(2600);
    await shot(p, '07-practice-overlay');
    await start(p, 'Options');
    await sleep(500);
    await shot(p, '08-options-controls');
    await p.mouse.click(640, 100); // in case tabs are clickable; harmless otherwise
    await key(p, 'ArrowRight');
    await sleep(300);
    await shot(p, '09-options-tab2');
    await start(p, 'Extras');
    await sleep(500);
    await shot(p, '10-extras-howto');
    for (let i = 1; i <= 4; i++) { await key(p, 'ArrowRight'); await sleep(300); await shot(p, `1${i}-extras-tab${i + 1}`); }

    // Online: two pages in one room.
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => (window as any).game?.scene?.isActive('Select'), { timeout: 30000 });
    await sleep(500);
    await key(p, 'Space'); await sleep(300);
    await key(p, 'Enter'); await sleep(200);
    await key(p, 'ArrowDown'); await key(p, 'ArrowDown');
    await key(p, 'Enter'); // CREATE ONLINE ROOM -> name prompt
    await sleep(500);
    const hasInput = await p.$('input');
    if (hasInput) { await p.type('input', 'Smoke P1'); await key(p, 'Enter'); }
    await p.waitForFunction(() => location.search.includes('room='), { timeout: 10000 });
    const roomUrl = await p.evaluate(() => location.href);
    await sleep(500);
    const q = await open(browser, roomUrl, 'p2');
    await key(q, 'Space'); await sleep(400);
    const hasInput2 = await q.$('input');
    if (hasInput2) { await q.type('input', 'Smoke P2'); await key(q, 'Enter'); }
    await sleep(1200);
    await shot(p, '15-online-lobby');
    await key(p, 'Enter'); await key(q, 'Enter');
    await sleep(3500);
    await shot(q, '16-online-fight-p2-view');
    const onlineScene = await q.evaluate(() => (window as any).game.scene.getScenes(true).map((s: any) => s.scene.key).join(','));
    console.log('online scene (p2):', onlineScene, ' room:', roomUrl.replace(/.*room=/, ''));
  } finally {
    await browser.close();
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  console.log(`screenshots in ${out}`);
  if (errors.length) { console.error('CONSOLE ERRORS:\n' + errors.join('\n')); process.exit(1); }
  console.log('SMOKE PASSED (no console errors)');
  process.exit(0);
}
void main().catch((e) => { console.error(e); console.error(errors.join('\n')); process.exit(1); });
