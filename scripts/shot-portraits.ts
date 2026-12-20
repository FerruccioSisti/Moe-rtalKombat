// Screenshots the select grid and fight HUD portraits plus every head cutout, to check the crops.
//   npm run build && npx tsx scripts/shot-portraits.ts   -> screenshots/portraits/*.png
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { createGameServer } from '../server/index';

const exe = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome']
  .filter(Boolean).find((c) => fs.existsSync(c!))!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const OUT = 'screenshots/portraits';

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moertal-shot-'));
  const srv = await createGameServer({ port: 0, dataDir, staticDir: path.resolve('dist'), quiet: true });
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--mute-audio'] });
  fs.mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`http://localhost:${srv.port}/`);
  await page.waitForFunction(() => (window as any).game?.scene?.isActive('Select'), { timeout: 30000 });
  await page.keyboard.press('Space');
  const start = async (scene: string, data: object, wait: number) => {
    await page.evaluate((s, d) => {
      const g = (window as any).game;
      for (const sc of g.scene.getScenes(true)) g.scene.stop(sc.scene.key);
      g.scene.start(s, d);
    }, scene, data);
    await sleep(wait);
  };
  await start('Select', { mode: 'local' }, 1000);
  await page.screenshot({ path: `${OUT}/select.png` });
  for (const fids of [[0, 12], [4, 10], [21, 8]]) {
    await start('Fight', { mode: 'practice', fids }, 1500);
    await page.screenshot({ path: `${OUT}/fight-${fids.join('-')}.png`, clip: { x: 0, y: 0, width: 1280, height: 420 } });
  }
  // Every head cutout texture on one sheet.
  const sheet = await page.evaluate(() => {
    const g = (window as any).game;
    const tex = g.textures;
    const keys: string[] = tex.getTextureKeys().filter((k: string) => k.startsWith('head_'));
    const c = document.createElement('canvas');
    c.width = 11 * 120; c.height = Math.ceil(keys.length / 11) * 150;
    const x = c.getContext('2d')!;
    x.fillStyle = '#444'; x.fillRect(0, 0, c.width, c.height);
    keys.forEach((k, i) => {
      const src = tex.get(k).getSourceImage() as HTMLCanvasElement;
      const s = Math.min(110 / src.width, 140 / src.height);
      x.drawImage(src, (i % 11) * 120 + 5, Math.floor(i / 11) * 150 + 5, src.width * s, src.height * s);
    });
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(`${OUT}/heads.png`, Buffer.from(sheet.split(',')[1], 'base64'));
  await browser.close();
  console.log('saved to', OUT);
  process.exit(0); // the server's open sockets would otherwise keep the process alive
}
main().catch((e) => { console.error(e); process.exit(1); });
