// Checks that HTML panels stay centred on the canvas at different window sizes / pixel densities.
//   npm run build && npx tsx scripts/layout-check.ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { createGameServer } from '../server/index';

const exe = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome']
  .filter(Boolean).find((c) => fs.existsSync(c!))!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SIZES = [
  { width: 1280, height: 720, deviceScaleFactor: 1 },
  { width: 1920, height: 1080, deviceScaleFactor: 1 },
  { width: 1600, height: 1000, deviceScaleFactor: 1.5 },
  { width: 1150, height: 600, deviceScaleFactor: 2 },
];

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moertal-lc-'));
  const srv = await createGameServer({ port: 0, dataDir, staticDir: path.resolve('dist'), quiet: true });
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--mute-audio'] });
  let bad = 0;
  fs.mkdirSync('screenshots/layout', { recursive: true });
  for (const vp of SIZES) {
    const page = await browser.newPage();
    await page.setViewport(vp);
    await page.goto(`http://localhost:${srv.port}/`);
    await page.waitForFunction(() => (window as any).game?.scene?.isActive('Select'), { timeout: 30000 });
    await page.keyboard.press('Space');
    const tag = `${vp.width}x${vp.height}@${vp.deviceScaleFactor}`;
    // [scene, data, selector, expected centre x in game px, expected top y (or null)]
    const cases: [string, object, string, number, number | null][] = [
      ['Select', { mode: 'title' }, '.footer', 640, null],
      ['Options', {}, '.scene-panel', 640, 96],
      ['Extras', {}, '.scene-panel', 640, 90],
      ['Fight', { mode: 'practice', fids: [21, 10] }, '.practice-ov', 180, null],
    ];
    for (const [scene, data, sel, cx, top] of cases) {
      await page.evaluate((s, d) => {
        const g = (window as any).game;
        for (const sc of g.scene.getScenes(true)) g.scene.stop(sc.scene.key);
        g.scene.start(s, d);
      }, scene, data);
      await sleep(scene === 'Fight' ? 1500 : 600);
      const r = await page.evaluate((sel) => {
        const c = document.querySelector('canvas')!.getBoundingClientRect();
        const e = document.querySelector(sel)?.getBoundingClientRect();
        if (!e) return null;
        const k = c.width / 1280;
        return { cx: (e.left + e.width / 2 - c.left) / k, top: (e.top - c.top) / k, w: e.width / k };
      }, sel);
      const okX = r && Math.abs(r.cx - cx) < 4;
      const okY = r && (top === null || Math.abs(r.top - top) < 4);
      if (!okX || !okY) bad++;
      console.log(`${okX && okY ? 'ok ' : 'BAD'} ${tag} ${scene} ${sel}: centre x ${r?.cx.toFixed(1)} (want ${cx})${top !== null ? `, top ${r?.top.toFixed(1)} (want ${top})` : ''}`);
      await page.screenshot({ path: `screenshots/layout/${tag}-${scene}.png` });
    }
    await page.close();
  }
  await browser.close();
  await srv.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
}
void main();
