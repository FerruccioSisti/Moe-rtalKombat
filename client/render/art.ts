// Builds runtime textures: portrait frames, head cutouts, the temple background,
// the gold "MOERTAL KOMBAT" wordmark and the small emblem + wordmark lockup.
import Phaser from 'phaser';
import { ROSTER } from '../../shared/fighters';
import { STAGE_W, STAGE_H, FLOOR_Y } from '../../shared/constants';

export const FONT = 'Teko';

export const SRC_KEY = { select: 'select', honorary: 'honorary' } as const;
export const portraitKey = (i: number) => `pt_${ROSTER[i].id}`;
export const headKey = (i: number) => `head_${ROSTER[i].id}`;

function srcImage(scene: Phaser.Scene, src: 'select' | 'honorary') {
  return scene.textures.get(SRC_KEY[src]).getSourceImage() as HTMLImageElement;
}

/** Portrait frames for the select grid (cropped straight from character_select.png). */
export function buildPortraits(scene: Phaser.Scene) {
  ROSTER.forEach((f, i) => {
    const r = f.art.portrait;
    const tex = scene.textures.get(SRC_KEY[r.src]);
    if (!tex.has(portraitKey(i))) tex.add(portraitKey(i), 0, r.x, r.y, r.w, r.h);
  });
}

/**
 * Shows a portrait at w x h centred on (x, y) without stretching it: scales it to cover the box and
 * trims the overflow (sides centred, top/bottom biased upward so foreheads survive and chins aren't lost).
 * Call again after setFrame(), since portraits differ in size.
 */
export function fitPortrait(img: Phaser.GameObjects.Image, x: number, y: number, w: number, h: number) {
  const fw = img.frame.width, fh = img.frame.height;
  const s = Math.max(w / fw, h / fh);
  const cw = w / s, ch = h / s;
  const cx = (fw - cw) / 2, cy = (fh - ch) * 0.4;
  img.setScale(s).setCrop(cx, cy, cw, ch);
  // The crop doesn't move the image's origin, so shift it to put the visible part at (x, y).
  img.setPosition(x - (cx + cw / 2 - fw / 2) * s, y - (cy + ch / 2 - fh / 2) * s);
  return img;
}

/** Head cutouts: crop, clip to a soft-edged ellipse. */
export function buildHeads(scene: Phaser.Scene) {
  ROSTER.forEach((f, i) => {
    const r = f.art.head;
    const img = srcImage(scene, r.src);
    const scale = Math.min(1, 160 / r.h);
    const w = Math.round(r.w * scale);
    const h = Math.round(r.h * scale);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, w, h);
    // Feathered ellipse mask.
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.max(w, h) * 0.52);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.82, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, h / w);
    ctx.translate(-w / 2, -h / 2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w / 2, w / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (scene.textures.exists(headKey(i))) scene.textures.remove(headKey(i));
    scene.textures.addCanvas(headKey(i), c);
  });
}

// ------------------------------------------------------------ wordmark

/** Draws gold Teko text with an orange-red glow (as in assets/logo-sheet.png). */
export function goldTextCanvas(text: string, size: number, opts: { glow?: number; spacing?: number; pad?: number } = {}) {
  const glow = opts.glow ?? 1;
  const pad = opts.pad ?? Math.round(size * 0.45);
  const font = `700 ${size}px ${FONT}, 'Arial Narrow', sans-serif`;
  const meas = document.createElement('canvas').getContext('2d')!;
  meas.font = font;
  const spacing = opts.spacing ?? size * 0.02;
  (meas as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
  const tw = Math.ceil(meas.measureText(text).width);
  const c = document.createElement('canvas');
  c.width = tw + pad * 2;
  c.height = Math.ceil(size * 1.0) + pad * 2;
  const ctx = c.getContext('2d')! as CanvasRenderingContext2D & { letterSpacing: string };
  ctx.font = font;
  ctx.letterSpacing = `${spacing}px`;
  ctx.textBaseline = 'alphabetic';
  const x = pad;
  const base = pad + size * 0.86; // Teko sits low; this centres the caps
  const top = base - size * 0.72;
  const grd = ctx.createLinearGradient(0, top, 0, base);
  grd.addColorStop(0, '#fff4cf');
  grd.addColorStop(0.38, '#f2c76a');
  grd.addColorStop(0.55, '#b8741f');
  grd.addColorStop(0.7, '#e8a948');
  grd.addColorStop(1, '#fbe2a0');
  if (glow > 0) {
    ctx.save();
    ctx.shadowColor = 'rgba(255, 90, 31, 0.85)';
    ctx.shadowBlur = size * 0.35 * glow;
    ctx.fillStyle = 'rgba(255, 110, 40, 0.55)';
    ctx.fillText(text, x, base);
    ctx.shadowBlur = size * 0.12 * glow;
    ctx.fillText(text, x, base);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(30, 8, 4, 0.9)';
  ctx.fillText(text, x, base + Math.max(1, size * 0.025));
  ctx.fillStyle = grd;
  ctx.fillText(text, x, base);
  return c;
}

export function addCanvasTexture(scene: Phaser.Scene, key: string, c: HTMLCanvasElement) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, c);
}

export function buildWordmarks(scene: Phaser.Scene) {
  addCanvasTexture(scene, 'wordmark', goldTextCanvas('MOERTAL KOMBAT', 120, { glow: 1.1 }));
  // Horizontal lockup: emblem + one-line wordmark (HUD / loading screen).
  const emblem = scene.textures.get('emblem256').getSourceImage() as HTMLImageElement;
  const word = goldTextCanvas('MOERTAL KOMBAT', 44, { glow: 0.6, pad: 10 });
  const eh = 46;
  const ew = Math.round((emblem.width / emblem.height) * eh);
  const c = document.createElement('canvas');
  c.width = ew + 4 + word.width;
  c.height = Math.max(eh + 8, word.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(emblem, 0, (c.height - eh) / 2, ew, eh);
  ctx.drawImage(word, ew + 4 - 10, (c.height - word.height) / 2 + 2);
  addCanvasTexture(scene, 'lockup', c);
}

// ------------------------------------------------------------ particles

export function buildFxTextures(scene: Phaser.Scene) {
  const g = scene.make.graphics({}, false);
  // soft dot
  for (let r = 16; r > 0; r--) { g.fillStyle(0xffffff, (1 - r / 16) * 0.25 + 0.02); g.fillCircle(16, 16, r); }
  g.generateTexture('soft', 32, 32);
  g.clear();
  // spark (streak)
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(12, 3, 24, 5);
  g.generateTexture('streak', 24, 6);
  g.clear();
  // star
  g.fillStyle(0xffffff, 1);
  const pts: Phaser.Geom.Point[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? 4 : 10;
    pts.push(new Phaser.Geom.Point(10 + Math.cos(a) * rr, 10 + Math.sin(a) * rr));
  }
  g.fillPoints(pts, true);
  g.generateTexture('star', 20, 20);
  g.clear();
  // ember
  g.fillStyle(0xffffff, 1);
  g.fillCircle(3, 3, 3);
  g.generateTexture('ember', 6, 6);
  g.clear();
  // leaf
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(6, 4, 12, 7);
  g.generateTexture('leaf', 12, 8);
  g.clear();
  // dollar bill
  g.fillStyle(0x2f6b3a, 1);
  g.fillRoundedRect(0, 0, 34, 18, 2);
  g.lineStyle(2, 0x9fe8a8, 1);
  g.strokeRoundedRect(2, 2, 30, 14, 2);
  g.fillStyle(0xbff5c4, 1);
  g.fillEllipse(17, 9, 9, 10);
  g.generateTexture('bill', 34, 18);
  g.clear();
  // ice shard
  g.fillStyle(0xcff4ff, 1);
  g.fillTriangle(0, 6, 14, 0, 10, 12);
  g.generateTexture('shard', 14, 12);
  g.destroy();
}

// ------------------------------------------------------------ background

/** Dark temple courtyard with banners and a full moon (drawn once with canvas 2D). */
export function buildBackground(scene: Phaser.Scene) {
  const W = STAGE_W;
  const H = STAGE_H;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  sky.addColorStop(0, '#120a1c');
  sky.addColorStop(0.45, '#2a1430');
  sky.addColorStop(0.8, '#4a1c22');
  sky.addColorStop(1, '#6a2a1a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Fiery glow behind the centre
  const glow = ctx.createRadialGradient(W / 2, FLOOR_Y - 40, 10, W / 2, FLOOR_Y - 40, 520);
  glow.addColorStop(0, 'rgba(255,140,60,0.55)');
  glow.addColorStop(0.4, 'rgba(200,60,30,0.25)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Moon
  const mx = W - 250, my = 120, mr = 62;
  const mg = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3);
  mg.addColorStop(0, 'rgba(220,225,255,0.45)');
  mg.addColorStop(1, 'rgba(220,225,255,0)');
  ctx.fillStyle = mg;
  ctx.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
  const moon = ctx.createRadialGradient(mx - 15, my - 15, 5, mx, my, mr);
  moon.addColorStop(0, '#fbfbff');
  moon.addColorStop(1, '#c9cbe0');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,150,180,0.35)';
  for (const [dx, dy, r] of [[-20, -10, 12], [15, 18, 9], [22, -22, 6], [-8, 26, 7]]) {
    ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2); ctx.fill();
  }

  // Clouds
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = 40 + rnd() * 260, rw = 120 + rnd() * 220, rh = 18 + rnd() * 30;
    const cg = ctx.createRadialGradient(x, y, 0, x, y, rw);
    cg.addColorStop(0, `rgba(${110 + rnd() * 40},${70 + rnd() * 30},${110 + rnd() * 30},0.22)`);
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, rh / rw);
    ctx.beginPath(); ctx.arc(0, 0, rw, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Far mountains
  ctx.fillStyle = '#24121e';
  ctx.beginPath();
  ctx.moveTo(0, 430);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 380 + Math.sin(x * 0.01) * 40 + rnd() * 30);
  ctx.lineTo(W, FLOOR_Y); ctx.lineTo(0, FLOOR_Y); ctx.fill();

  // Temple gate silhouette in the middle
  const tc = '#1a0c12';
  ctx.fillStyle = tc;
  const gx = W / 2;
  ctx.fillRect(gx - 260, 260, 40, FLOOR_Y - 260);
  ctx.fillRect(gx + 220, 260, 40, FLOOR_Y - 260);
  ctx.fillRect(gx - 140, 300, 30, FLOOR_Y - 300);
  ctx.fillRect(gx + 110, 300, 30, FLOOR_Y - 300);
  // roofs
  const roof = (y: number, half: number, h: number) => {
    ctx.beginPath();
    ctx.moveTo(gx - half - 40, y + h);
    ctx.quadraticCurveTo(gx - half, y + h * 0.4, gx - half * 0.7, y);
    ctx.lineTo(gx + half * 0.7, y);
    ctx.quadraticCurveTo(gx + half, y + h * 0.4, gx + half + 40, y + h);
    ctx.closePath();
    ctx.fill();
  };
  roof(215, 300, 50);
  roof(160, 200, 50);
  ctx.fillRect(gx - 230, 255, 460, 14);
  // arch glow
  const ag = ctx.createLinearGradient(0, 300, 0, FLOOR_Y);
  ag.addColorStop(0, 'rgba(255,120,40,0.0)');
  ag.addColorStop(1, 'rgba(255,120,40,0.35)');
  ctx.fillStyle = ag;
  ctx.fillRect(gx - 110, 300, 220, FLOOR_Y - 300);

  // Side pillars + banners
  const emblem = scene.textures.get('emblem256').getSourceImage() as HTMLImageElement;
  const banner = (x: number, color: string, dark: string) => {
    ctx.fillStyle = '#140a0e';
    ctx.fillRect(x - 10, 120, 20, FLOOR_Y - 120);
    ctx.fillRect(x - 60, 116, 120, 10);
    const bg = ctx.createLinearGradient(x - 46, 0, x + 46, 0);
    bg.addColorStop(0, dark);
    bg.addColorStop(0.5, color);
    bg.addColorStop(1, dark);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(x - 46, 128);
    ctx.lineTo(x + 46, 128);
    ctx.lineTo(x + 46, 400);
    ctx.lineTo(x, 380);
    ctx.lineTo(x - 46, 400);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,176,74,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 0.55;
    const ew = 64, eh = ew * (emblem.height / emblem.width);
    ctx.drawImage(emblem, x - ew / 2, 190, ew, eh);
    ctx.globalAlpha = 1;
  };
  banner(110, '#8e1b1b', '#3a0808');
  banner(W - 110, '#1b3a8e', '#08143a');

  // Trees with red leaves at the left edge
  for (let i = 0; i < 160; i++) {
    const x = rnd() * 260 - 40, y = 40 + rnd() * 260;
    ctx.fillStyle = `rgba(${170 + rnd() * 80},${30 + rnd() * 40},${20 + rnd() * 20},${0.25 + rnd() * 0.4})`;
    ctx.beginPath(); ctx.arc(x, y, 4 + rnd() * 10, 0, Math.PI * 2); ctx.fill();
  }

  // Floor
  const fl = ctx.createLinearGradient(0, FLOOR_Y, 0, H);
  fl.addColorStop(0, '#3a2420');
  fl.addColorStop(1, '#120a0a');
  ctx.fillStyle = fl;
  ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const y = FLOOR_Y + Math.pow(i / 6, 1.6) * (H - FLOOR_Y);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  for (let i = -12; i <= 12; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 60, FLOOR_Y);
    ctx.lineTo(W / 2 + i * 150, H);
    ctx.stroke();
  }
  const edge = ctx.createLinearGradient(0, FLOOR_Y - 6, 0, FLOOR_Y + 10);
  edge.addColorStop(0, 'rgba(255,150,80,0)');
  edge.addColorStop(0.5, 'rgba(255,150,80,0.25)');
  edge.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, FLOOR_Y - 6, W, 16);

  // Vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  addCanvasTexture(scene, 'bg', c);
}

/** Phaser text in Teko with optional gold gradient. */
export function text(scene: Phaser.Scene, x: number, y: number, str: string, size: number, color = '#f4ead8', weight = 600) {
  return scene.add.text(x, y, str, {
    fontFamily: `${FONT}, 'Arial Narrow', sans-serif`, fontSize: `${size}px`, color, fontStyle: String(weight),
    padding: { top: Math.round(size * 0.12), bottom: 2 },
  });
}

/** Big announcer-style gold text as an image (built per string, cached). */
export function goldImage(scene: Phaser.Scene, x: number, y: number, str: string, size: number) {
  const key = `gold_${size}_${str}`;
  if (!scene.textures.exists(key)) addCanvasTexture(scene, key, goldTextCanvas(str, size, { glow: 1 }));
  return scene.add.image(x, y, key);
}
