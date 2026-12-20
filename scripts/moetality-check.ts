// Plays every fighter's Moetality in the real renderer (headless browser) and fails on any console
// error. Saves one mid-animation screenshot per fighter to ./screenshots/moetality.
//   npm run build && npx tsx scripts/moetality-check.ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { createGameServer } from '../server/index';
import { ROSTER } from '../shared/fighters';

const exe = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome']
  .filter(Boolean).find((c) => fs.existsSync(c!))!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const out = path.resolve('screenshots/moetality');

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moertal-mt-'));
  const srv = await createGameServer({ port: 0, dataDir, staticDir: path.resolve('dist'), quiet: true });
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--mute-audio'] });
  const errors: string[] = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${srv.port}/`);
  await page.waitForFunction(() => (window as any).game?.scene?.isActive('Select'), { timeout: 30000 });
  await page.keyboard.press('Space');
  const only = process.argv[2] ? [Number(process.argv[2])] : ROSTER.map((_, i) => i);
  let landed = 0;
  for (const fid of only) {
    const before = errors.length;
    await page.evaluate((f) => {
      const g = (window as any).game;
      for (const sc of g.scene.getScenes(true)) g.scene.stop(sc.scene.key);
      g.scene.start('Fight', { mode: 'local', fids: [f, (f + 5) % 22] });
    }, fid);
    await page.waitForFunction(() => (window as any).game.scene.getScene('Fight')?.state?.phase === 'fight', { timeout: 15000 });
    // Final round, P2 one hit from death: knock them out directly.
    await page.evaluate(() => {
      const s = (window as any).game.scene.getScene('Fight').state;
      s.fighters[0].wins = 1;
      s.fighters[1].hp = 0;
    });
    await page.waitForFunction(() => (window as any).game.scene.getScene('Fight').state.phase === 'finish', { timeout: 15000 });
    await page.waitForFunction(() => (window as any).game.scene.getScene('Fight').state.phaseT > 60, { timeout: 15000 });
    await page.keyboard.down('KeyS');
    await sleep(120);
    await page.keyboard.press('KeyE');
    await sleep(80);
    await page.keyboard.up('KeyS');
    const ok = await page.waitForFunction(() => (window as any).game.scene.getScene('Fight').state.phase === 'moetality', { timeout: 6000 }).then(() => true, () => false);
    if (ok) {
      landed++;
      await sleep(2600);
      await page.screenshot({ path: path.join(out, `${String(fid + 1).padStart(2, '0')}-${ROSTER[fid].id}.png`) as `${string}.png` });
      await page.waitForFunction(() => (window as any).game.scene.getScene('Fight').state.phase === 'matchEnd', { timeout: 15000 }).catch(() => errors.push(`${ROSTER[fid].id}: never reached matchEnd`));
    } else errors.push(`${ROSTER[fid].id}: Moetality did not trigger`);
    console.log(`${ROSTER[fid].name}: ${ok ? 'ok' : 'NOT TRIGGERED'}${errors.length > before ? '  ERR ' + errors.slice(before).join(' | ') : ''}`);
  }
  await browser.close();
  await srv.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
  console.log(`${landed}/${only.length} Moetalities played`);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  process.exit(0);
}
void main().catch((e) => { console.error(e); process.exit(1); });
