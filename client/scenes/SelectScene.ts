// Title screen + character select + online lobby (one scene, laid out like character_select.png).
import Phaser from 'phaser';
import { ROSTER, GRID_COLS, DEFAULT_P1, DEFAULT_P2 } from '../../shared/fighters';
import { FighterView, demoFighter } from '../render/fighterView';
import { portraitKey, text, FONT, fitPortrait } from '../render/art';
import { input } from '../input';
import { audio } from '../audio';
import { settings, saveSettings } from '../settings';
import { selectFooter, cap, capText, bindingCaps, escapeHtml, el, addDom } from '../ui/keycaps';
import { askName, promptText, toast, copyText, accountModal } from '../ui/overlay';
import { net, newNet, dropNet, account } from '../net';
import type { ServerMsg, RoomView } from '../../shared/protocol';
import type { FighterState } from '../../shared/sim/types';

export type SelectMode = 'title' | 'pickMain' | 'local' | 'practice' | 'online' | 'joinLink';
type Focus = 'press' | 'menu' | 'kombat' | 'grid';

const TITLE_MENU = ['KOMBAT', 'CHARACTER SELECT', 'OPTIONS', 'EXTRAS', 'QUIT'];
const KOMBAT_MENU = ['PRACTICE VS CPU', 'LOCAL 2 PLAYER', 'CREATE ONLINE ROOM', 'JOIN ONLINE ROOM', 'BACK'];

const TILE_W = 96, TILE_H = 88, GAP = 6;
const GRID_X0 = (1280 - (GRID_COLS * TILE_W + (GRID_COLS - 1) * GAP)) / 2;
const GRID_Y0 = 474;
const ROWS = Math.ceil(ROSTER.length / GRID_COLS);

export class SelectScene extends Phaser.Scene {
  mode: SelectMode = 'title';
  focus: Focus = 'menu';
  menuIdx = 0;
  cur: [number, number] = [DEFAULT_P1, DEFAULT_P2];
  locked: [boolean, boolean] = [false, false];
  practiceStage = 0; // 0 = picking own fighter, 1 = picking CPU
  views!: [FighterView, FighterView];
  demo!: [FighterState, FighterState];
  tiles: Phaser.GameObjects.Container[] = [];
  cursorG!: Phaser.GameObjects.Graphics;
  menuG!: Phaser.GameObjects.Graphics;
  menuTexts: Phaser.GameObjects.Text[] = [];
  bannerTexts: Phaser.GameObjects.Text[] = [];
  bannerSubs: Phaser.GameObjects.Text[] = [];
  centerDom: Phaser.GameObjects.DOMElement | null = null;
  pressText: Phaser.GameObjects.Text | null = null;
  rouletting = false;
  private unsub: (() => void)[] = [];
  private room: RoomView | null = null;
  private starting = false;

  constructor() { super('Select'); }

  init(data: { mode?: SelectMode; room?: string }) {
    this.mode = data.mode ?? 'title';
    this.menuIdx = 0;
    this.locked = [false, false];
    this.practiceStage = 0;
    this.rouletting = false;
    this.starting = false;
    this.menuTexts = [];
    this.tiles = [];
    this.bannerTexts = [];
    this.bannerSubs = [];
    this.centerDom = null;
    this.pressText = null;
    this.room = null;
    this.cur = [settings.main, DEFAULT_P2 === settings.main ? DEFAULT_P1 : DEFAULT_P2];
    (this as unknown as { joinRoom?: string }).joinRoom = data.room;
  }

  create() {
    audio.playMusic('menu');
    audio.duck(false);
    this.add.image(640, 360, 'bg');
    // embers + leaves
    this.add.particles(0, 0, 'ember', {
      x: { min: 0, max: 1280 }, y: 730, lifespan: 6000, speedY: { min: -60, max: -20 }, speedX: { min: -15, max: 15 },
      scale: { start: 0.8, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xff7a2e, 0xffb02e, 0xff3010], frequency: 120, blendMode: 'ADD',
    });
    this.add.particles(0, 0, 'leaf', {
      x: { min: -40, max: 300 }, y: -10, lifespan: 9000, speedY: { min: 20, max: 50 }, speedX: { min: 5, max: 40 },
      rotate: { start: 0, end: 360 }, tint: [0xc0301a, 0xe04a20, 0x8a1a10], alpha: 0.8, frequency: 700,
    });

    // Featured fighters (behind the grid, like the reference)
    this.views = [new FighterView(this, this.cur[0], 1.75), new FighterView(this, this.cur[1], 1.75)];
    this.views.forEach((v) => v.setDepth(5));
    this.demo = [demoFighter(this.cur[0], 1), demoFighter(this.cur[1], -1)];

    // Emblem + wordmark (the emblem replaces the dragon from the reference image)
    const glow = this.add.image(640, 92, 'soft').setScale(9, 7).setTint(0xff5a1f).setAlpha(0.35).setBlendMode('ADD').setDepth(8);
    this.tweens.add({ targets: glow, alpha: 0.2, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const emblem = this.add.image(640, 90, 'emblem').setDepth(9);
    emblem.setScale(150 / emblem.height);
    const word = this.add.image(640, 188, 'wordmark').setDepth(10);
    word.setScale(640 / word.width);

    this.buildBanners();
    this.menuG = this.add.graphics().setDepth(11);
    this.buildGrid();
    this.cursorG = this.add.graphics().setDepth(21);

    // Footer: [<][>] SELECT  [ENTER] CONFIRM  [ESC] BACK  [R] RANDOM MOE
    const footer = selectFooter({
      confirm: () => this.handleKey('Enter'),
      back: () => this.handleKey('Escape'),
      random: () => this.handleKey('KeyR'),
    });
    addDom(this, 640, 693, footer).setDepth(30);

    this.unsub.push(input.onKey((code) => this.handleKey(code)));
    this.buildAccountChip();
    this.events.once('shutdown', () => this.cleanup());

    if (this.mode === 'joinLink') {
      this.mode = 'title';
      const code = (this as unknown as { joinRoom?: string }).joinRoom ?? '';
      this.setFocus('menu');
      void this.goOnline(code);
    } else if (this.mode === 'online') {
      this.enterOnline();
    } else if (this.mode === 'title') {
      this.setFocus(audio.unlocked ? 'menu' : 'press');
    } else {
      this.setFocus('grid');
    }
  }

  cleanup() {
    this.unsub.forEach((u) => u());
    this.unsub = [];
    this.accountChip?.remove();
    this.accountChip = null;
  }

  // ------------------------------------------------------------ account chip (top-left)
  private accountChip: HTMLDivElement | null = null;
  private accountListener = () => this.renderAccountChip();
  buildAccountChip() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:10px;left:10px;z-index:40;display:flex;gap:8px;align-items:center;font-family:Teko,sans-serif;';
    document.body.appendChild(d);
    this.accountChip = d;
    account.listeners.add(this.accountListener);
    this.events.once('shutdown', () => account.listeners.delete(this.accountListener));
    this.renderAccountChip();
  }
  renderAccountChip() {
    const d = this.accountChip;
    if (!d) return;
    const u = account.user;
    d.innerHTML = u
      ? `<span class="btn" style="cursor:default">${escapeHtml(u.username)} · ${u.wins}W ${u.losses}L</span><button class="btn" data-out>Sign out</button>`
      : `<span class="btn" style="cursor:default;color:#c9b79a">Guest</span><button class="btn hot" data-in>Sign in</button><button class="btn" data-reg>Create account</button>`;
    d.querySelector('[data-in]')?.addEventListener('click', () => { void accountModal('login'); });
    d.querySelector('[data-reg]')?.addEventListener('click', () => { void accountModal('register'); });
    d.querySelector('[data-out]')?.addEventListener('click', () => { void account.logout(); toast('Signed out'); });
    d.style.display = this.mode === 'online' ? 'none' : 'flex';
  }

  // ------------------------------------------------------------ layout pieces
  buildBanners() {
    const g = this.add.graphics().setDepth(12);
    const banner = (side: 0 | 1) => {
      const col = side === 0 ? 0x8e1b1b : 0x1b3a8e;
      const glow = side === 0 ? 0xff3a2a : 0x3a7aff;
      const y = 420, h = 46;
      const pts = side === 0
        ? [[0, y], [430, y], [460, y + h / 2], [430, y + h], [0, y + h]]
        : [[1280, y], [850, y], [820, y + h / 2], [850, y + h], [1280, y + h]];
      g.fillStyle(col, 0.92);
      g.fillPoints(pts.map(([x, yy]) => new Phaser.Geom.Point(x, yy)), true);
      g.lineStyle(2, glow, 1);
      g.strokePoints(pts.map(([x, yy]) => new Phaser.Geom.Point(x, yy)), true);
      const tagX = side === 0 ? 34 : 1246;
      text(this, tagX, y + h / 2, side === 0 ? 'P1' : 'P2', 30, '#f4ead8', 700).setOrigin(0.5).setDepth(13).setShadow(0, 0, '#000', 6);
      const name = text(this, side === 0 ? 74 : 1206, y + h / 2 + 1, '', 36, '#f4ead8', 700).setOrigin(side === 0 ? 0 : 1, 0.5).setDepth(13).setShadow(0, 0, '#000', 6);
      const sub = text(this, side === 0 ? 74 : 1206, y - 14, '', 22, '#f2c76a', 600).setOrigin(side === 0 ? 0 : 1, 0.5).setDepth(22).setShadow(0, 0, '#000', 6);
      this.bannerTexts[side] = name;
      this.bannerSubs[side] = sub;
    };
    banner(0);
    banner(1);
  }

  buildGrid() {
    for (let i = 0; i < ROSTER.length; i++) {
      const f = ROSTER[i];
      const col = i % GRID_COLS, row = Math.floor(i / GRID_COLS);
      const x = GRID_X0 + col * (TILE_W + GAP) + TILE_W / 2;
      const y = GRID_Y0 + row * (TILE_H + GAP) + TILE_H / 2;
      const c = this.add.container(x, y).setDepth(20);
      const frame = this.add.rectangle(0, 0, TILE_W, TILE_H, 0x120a0a).setStrokeStyle(2, f.honorary ? 0xf2c76a : 0x9a7432);
      const pic = fitPortrait(this.add.image(0, 0, 'select', portraitKey(i)), 0, -9, TILE_W - 6, TILE_H - 24);
      const plate = this.add.rectangle(0, TILE_H / 2 - 10, TILE_W - 4, 18, 0x000000, 0.75);
      c.add([frame, pic, plate]);
      if (f.honorary) {
        frame.setFillStyle(0x2a1a08);
        const g = this.add.graphics();
        // laurels
        g.lineStyle(2, 0xf2c76a, 1);
        for (const s of [-1, 1]) {
          for (let k = 0; k < 4; k++) {
            g.fillStyle(0xf2c76a, 1);
            g.fillEllipse(s * (40 - k * 2), 26 - k * 7, 6, 3);
          }
        }
        const lbl = text(this, 0, TILE_H / 2 - 10, 'HONOURARY MOE', 15, '#f2c76a', 700).setOrigin(0.5);
        c.add([g, lbl]);
        const glow = this.add.rectangle(0, 0, TILE_W + 6, TILE_H + 6).setStrokeStyle(3, 0xffb02e, 0.6);
        c.add(glow);
        c.sendToBack(glow);
        this.tweens.add({ targets: glow, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
      } else {
        const name = f.name.toUpperCase();
        const lbl = text(this, 0, TILE_H / 2 - 10, name, 16, '#f4ead8', 600).setOrigin(0.5);
        if (lbl.width > TILE_W - 8) lbl.setScale((TILE_W - 8) / lbl.width);
        c.add(lbl);
      }
      frame.setInteractive({ useHandCursor: true });
      frame.on('pointerover', () => this.pointerTile(i, false));
      frame.on('pointerdown', () => this.pointerTile(i, true));
      this.tiles.push(c);
    }
  }

  // ------------------------------------------------------------ focus / center panel
  setFocus(f: Focus) {
    this.focus = f;
    this.menuTexts.forEach((t) => t.destroy());
    this.menuTexts = [];
    this.menuG.clear();
    this.centerDom?.destroy();
    this.centerDom = null;
    this.pressText?.destroy();
    this.pressText = null;

    if (f === 'press') {
      this.pressText = text(this, 640, 300, 'PRESS ANY KEY', 40, '#f4ead8', 600).setOrigin(0.5).setDepth(12);
      this.tweens.add({ targets: this.pressText, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
      const unlockOnce = () => { if (this.focus === 'press') { audio.ui('confirm'); this.setFocus('menu'); } };
      audio.onUnlock(() => this.time.delayedCall(30, unlockOnce));
      this.input.once('pointerdown', () => audio.unlock());
      return;
    }
    if (f === 'menu' || f === 'kombat') {
      const items = f === 'menu' ? TITLE_MENU : KOMBAT_MENU;
      this.menuIdx = Math.min(this.menuIdx, items.length - 1);
      items.forEach((label, i) => {
        const t = text(this, 640, 0, label, 30, '#f4ead8', 600).setOrigin(0.5).setDepth(12);
        t.setInteractive({ useHandCursor: true });
        t.on('pointerover', () => { if (this.menuIdx !== i) { this.menuIdx = i; audio.ui('move'); this.drawMenu(); } });
        t.on('pointerdown', () => { this.menuIdx = i; this.activateMenu(); });
        this.menuTexts.push(t);
      });
      this.drawMenu();
    } else if (f === 'grid') {
      this.buildGridCenter();
    }
    this.refresh();
  }

  drawMenu() {
    const g = this.menuG;
    g.clear();
    const y0 = 262;
    this.menuTexts.forEach((t, i) => {
      const sel = i === this.menuIdx;
      const y = y0 + (i === 0 ? 0 : 14) + i * 31;
      t.setY(y);
      t.setFontSize(sel ? 38 : 28);
      t.setColor(sel ? '#f2c76a' : '#e8dcc8');
      if (sel) {
        const w = 300, h = 44;
        const pts = [[640 - w / 2, y], [640 - w / 2 + 18, y - h / 2], [640 + w / 2 - 18, y - h / 2], [640 + w / 2, y], [640 + w / 2 - 18, y + h / 2], [640 - w / 2 + 18, y + h / 2]];
        g.fillStyle(0x1a0a06, 0.85);
        g.fillPoints(pts.map(([x, yy]) => new Phaser.Geom.Point(x, yy)), true);
        g.lineStyle(6, 0xff7a2e, 0.25);
        g.strokePoints(pts.map(([x, yy]) => new Phaser.Geom.Point(x, yy)), true);
        g.lineStyle(2, 0xffb02e, 1);
        g.strokePoints(pts.map(([x, yy]) => new Phaser.Geom.Point(x, yy)), true);
        if (this.focus === 'menu' && TITLE_MENU[i] === 'CHARACTER SELECT') {
          g.fillStyle(0xf2c76a, 1);
          g.fillTriangle(640 - w / 2 - 22, y, 640 - w / 2 - 10, y - 9, 640 - w / 2 - 10, y + 9);
          g.fillTriangle(640 + w / 2 + 22, y, 640 + w / 2 + 10, y - 9, 640 + w / 2 + 10, y + 9);
        }
      } else if (i < this.menuTexts.length - 1) {
        g.lineStyle(1, 0x9a7432, 0.45);
        g.lineBetween(640 - 130, y + 16, 640 + 130, y + 16);
      }
    });
  }

  buildGridCenter() {
    let html = '';
    if (this.mode === 'local') {
      html = `<div class="card" style="width:520px;padding:12px 16px;gap:8px;background:rgba(14,10,11,.88)">
        <p class="act" style="text-align:center;color:#f4ead8">Local 2 player: pick your Moes</p>
        <div class="row" style="justify-content:space-between">
          <div class="row" style="gap:5px"><span class="act" style="font-size:20px;color:#ff6a5a">P1</span>${cap('KeyW', 'xs')}${cap('KeyA', 'xs')}${cap('KeyS', 'xs')}${cap('KeyD', 'xs')}<span class="or">move</span>${bindingCaps('p1', 'light', 'xs', { allowMouse: false, max: 1 })}<span class="or">lock in</span></div>
          <div class="row" style="gap:5px"><span class="act" style="font-size:20px;color:#6a9aff">P2</span>${cap('ArrowLeft', 'xs')}${cap('ArrowUp', 'xs')}${cap('ArrowDown', 'xs')}${cap('ArrowRight', 'xs')}<span class="or">move</span>${bindingCaps('p2', 'light', 'xs', { max: 1 })}<span class="or">lock in</span></div>
        </div></div>`;
    } else if (this.mode === 'practice') {
      html = `<div class="card" style="width:420px;padding:12px 16px;gap:6px;background:rgba(14,10,11,.88);align-items:center">
        <p class="act" style="color:#f4ead8">${this.practiceStage === 0 ? 'Practice: pick your Moe' : 'Now pick the CPU opponent'}</p>
        <div class="row" style="gap:6px">${capText('ENTER', 'xs')}<span class="or">or click to lock in</span>${capText('R', 'xs', true)}<span class="or">random</span></div></div>`;
    } else if (this.mode === 'pickMain') {
      html = `<div class="card" style="width:420px;padding:12px 16px;gap:6px;background:rgba(14,10,11,.88);align-items:center">
        <p class="act" style="color:#f4ead8">Choose your main Moe</p>
        <span class="or">Used as your default pick in every mode.</span></div>`;
    }
    if (html) this.centerDom = addDom(this, 640, 318, el(html)).setDepth(25);
  }

  // ------------------------------------------------------------ refresh visuals
  refresh() {
    const showP2 = this.mode !== 'pickMain';
    for (const side of [0, 1] as const) {
      let fid = this.cur[side];
      let sub = '';
      if (this.mode === 'online' && this.room) {
        const m = this.room.members.find((x) => x.role === (side === 0 ? 'p1' : 'p2'));
        if (m) { fid = m.fighter; sub = `${m.name}${m.ready ? '  ·  READY' : ''}${m.streak > 0 ? `  ·  ${m.streak} WIN STREAK` : ''}`; }
        else sub = side === 1 ? 'WAITING FOR A CHALLENGER...' : '';
      } else if (this.mode === 'practice' && side === 1) sub = this.locked[1] ? 'CPU · LOCKED IN' : 'CPU';
      else if (this.locked[side]) sub = 'LOCKED IN';
      if (side === 1 && !showP2) sub = '';
      this.views[side].setFighter(fid);
      if (this.demo[side].fid !== fid) { this.demo[side].fid = fid; this.demo[side].spFid = fid; }
      const name = this.bannerTexts[side];
      name.setText(ROSTER[fid].name.toUpperCase());
      name.setScale(1);
      if (name.width > 340) name.setScale(340 / name.width);
      this.bannerSubs[side].setText(sub);
    }
    this.drawCursors();
  }

  drawCursors() {
    const g = this.cursorG;
    g.clear();
    const showGrid = this.focus === 'grid' || this.mode === 'online';
    const players: (0 | 1)[] = this.mode === 'pickMain' ? [0] : this.mode === 'practice' ? (this.practiceStage === 0 ? [0] : [0, 1]) : [0, 1];
    for (const p of players) {
      let idx = this.cur[p];
      if (this.mode === 'online' && this.room) {
        const m = this.room.members.find((x) => x.role === (p === 0 ? 'p1' : 'p2'));
        if (!m) continue;
        idx = m.fighter;
      }
      if (!showGrid && !(this.mode === 'title' && p === 0)) continue;
      const col = idx % GRID_COLS, row = Math.floor(idx / GRID_COLS);
      const x = GRID_X0 + col * (TILE_W + GAP), y = GRID_Y0 + row * (TILE_H + GAP);
      const color = p === 0 ? 0xff3a2a : 0x3a7aff;
      const inset = p === 1 && this.samePick() ? 5 : 0;
      const locked = this.mode === 'online' ? !!this.room?.members.find((x) => x.role === (p === 0 ? 'p1' : 'p2'))?.ready : this.locked[p];
      g.lineStyle(8, color, 0.25);
      g.strokeRect(x - 2 + inset, y - 2 + inset, TILE_W + 4 - inset * 2, TILE_H + 4 - inset * 2);
      g.lineStyle(locked ? 4 : 3, locked ? 0xffffff : color, 1);
      g.strokeRect(x + inset, y + inset, TILE_W - inset * 2, TILE_H - inset * 2);
      g.lineStyle(3, color, 1);
      if (locked) g.strokeRect(x + 3 + inset, y + 3 + inset, TILE_W - 6 - inset * 2, TILE_H - 6 - inset * 2);
      // P1/P2 tag
      g.fillStyle(color, 1);
      const tx = p === 0 ? x + 2 : x + TILE_W - 26;
      g.fillRect(tx, y - 12, 24, 14);
    }
  }
  samePick() {
    if (this.mode === 'online' && this.room) {
      const a = this.room.members.find((x) => x.role === 'p1'), b = this.room.members.find((x) => x.role === 'p2');
      return !!a && !!b && a.fighter === b.fighter;
    }
    return this.cur[0] === this.cur[1];
  }

  // ------------------------------------------------------------ input
  /** Which player a menu key controls in the grid (-1 = none). */
  gridPlayerFor(code: string): 0 | 1 | -1 {
    if (this.mode === 'local') {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code) || settings.bindings.p1.light.includes(code)) return this.locked[0] ? -1 : 0;
      if (code.startsWith('Arrow') || settings.bindings.p2.light.includes(code) || code === 'Enter' || code === 'NumpadEnter') return this.locked[1] ? -1 : 1;
      return -1;
    }
    if (this.mode === 'practice') return this.practiceStage === 0 ? 0 : 1;
    if (this.mode === 'online') {
      const me = net?.me();
      if (!me || me.role === 'spec' || me.ready) return -1;
      return me.role === 'p1' ? 0 : 1;
    }
    return 0;
  }

  handleKey(code: string) {
    if (this.starting) return;
    if (this.focus === 'press') return;
    if (this.focus === 'menu' || this.focus === 'kombat') {
      const items = this.focus === 'menu' ? TITLE_MENU : KOMBAT_MENU;
      if (code === 'ArrowUp' || code === 'KeyW') { this.menuIdx = (this.menuIdx + items.length - 1) % items.length; audio.ui('move'); this.drawMenu(); }
      else if (code === 'ArrowDown' || code === 'KeyS') { this.menuIdx = (this.menuIdx + 1) % items.length; audio.ui('move'); this.drawMenu(); }
      else if ((code === 'ArrowLeft' || code === 'ArrowRight' || code === 'KeyA' || code === 'KeyD') && this.focus === 'menu' && TITLE_MENU[this.menuIdx] === 'CHARACTER SELECT') {
        const d = code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1;
        this.cur[0] = (this.cur[0] + d + ROSTER.length) % ROSTER.length;
        settings.main = this.cur[0];
        saveSettings();
        audio.ui('move');
        this.refresh();
      } else if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') this.activateMenu();
      else if (code === 'Escape' && this.focus === 'kombat') { audio.ui('back'); this.menuIdx = 0; this.setFocus('menu'); }
      else if (code === 'KeyR' && this.focus === 'menu') { this.cur[0] = Phaser.Math.Between(0, ROSTER.length - 1); settings.main = this.cur[0]; saveSettings(); audio.ui('random'); this.refresh(); }
      return;
    }
    // grid
    if (this.rouletting) return;
    if (code === 'Escape') { this.back(); return; }
    if (code === 'KeyR') { this.random(); return; }
    const p = this.gridPlayerFor(code);
    if (p === -1) {
      if (this.mode === 'online' && (code === 'Enter' || code === 'NumpadEnter')) {
        const me = net?.me();
        if (me?.ready) { /* already ready */ }
      }
      return;
    }
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
      KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1],
    };
    if (this.mode === 'local' && p === 1 && code.startsWith('Key')) return;
    if (dirs[code]) { this.moveCursor(p, dirs[code][0], dirs[code][1]); return; }
    const confirm = code === 'Enter' || code === 'NumpadEnter' || code === 'Space'
      || (this.mode === 'local' ? settings.bindings[p === 0 ? 'p1' : 'p2'].light.includes(code) : settings.bindings.p1.light.includes(code));
    if (confirm) this.lockIn(p);
  }

  pointerTile(i: number, click: boolean) {
    if (this.focus === 'menu' && this.mode === 'title') {
      if (click) { this.menuIdx = 1; this.cur[0] = i; this.activateMenu(); }
      return;
    }
    if (this.focus !== 'grid' || this.rouletting || this.starting) return;
    let p: 0 | 1 | -1 = this.mode === 'local' ? (this.locked[0] ? (this.locked[1] ? -1 : 1) : 0) : this.gridPlayerFor('Enter');
    if (this.mode === 'online') p = this.gridPlayerFor('Mouse');
    if (p === -1) return;
    if (this.cur[p] !== i) { this.cur[p] = i; audio.ui('move'); this.onCursorChanged(p); }
    if (click) this.lockIn(p);
  }

  moveCursor(p: 0 | 1, dx: number, dy: number) {
    let i = this.cur[p];
    let col = i % GRID_COLS, row = Math.floor(i / GRID_COLS);
    col = (col + dx + GRID_COLS) % GRID_COLS;
    row = (row + dy + ROWS) % ROWS;
    i = Math.min(ROSTER.length - 1, row * GRID_COLS + col);
    this.cur[p] = i;
    audio.ui('move');
    this.onCursorChanged(p);
  }

  onCursorChanged(p: 0 | 1) {
    if (this.mode === 'online') net?.send({ t: 'cursor', fighter: this.cur[p] });
    this.refresh();
  }

  lockIn(p: 0 | 1) {
    if (this.mode === 'online') {
      net?.send({ t: 'ready', fighter: this.cur[p] });
      audio.ui('lock_in');
      this.taunt(p);
      return;
    }
    this.locked[p] = true;
    audio.ui('lock_in');
    this.taunt(p);
    if (this.mode === 'pickMain') {
      settings.main = this.cur[0];
      saveSettings();
      this.time.delayedCall(700, () => { this.mode = 'title'; this.locked = [false, false]; this.menuIdx = 1; this.setFocus('menu'); });
    } else if (this.mode === 'practice') {
      if (this.practiceStage === 0) {
        this.practiceStage = 1;
        if (this.cur[1] === this.cur[0]) this.cur[1] = (this.cur[0] + 11) % ROSTER.length;
        this.setFocus('grid');
      } else this.startLocalFight();
    } else if (this.mode === 'local' && this.locked[0] && this.locked[1]) this.startLocalFight();
    this.refresh();
  }

  taunt(p: 0 | 1) {
    this.demo[p].state = 'taunt';
    this.demo[p].t = 0;
  }

  random() {
    let p: 0 | 1 | -1;
    if (this.mode === 'local') p = !this.locked[0] ? 0 : !this.locked[1] ? 1 : -1;
    else p = this.gridPlayerFor('KeyR');
    if (p === -1) return;
    const player = p;
    this.rouletting = true;
    audio.ui('random');
    let n = 0;
    const final = Phaser.Math.Between(0, ROSTER.length - 1);
    this.time.addEvent({
      delay: 45, repeat: 13, callback: () => {
        n++;
        this.cur[player] = n === 14 ? final : Phaser.Math.Between(0, ROSTER.length - 1);
        this.refresh();
        if (n === 14) {
          this.rouletting = false;
          this.onCursorChanged(player);
          this.lockIn(player);
        }
      },
    });
  }

  back() {
    audio.ui('back');
    if (this.mode === 'online') {
      const me = net?.me();
      if (me?.ready) { net?.send({ t: 'unready' }); return; }
      dropNet();
      this.mode = 'title';
      this.renderAccountChip();
      this.room = null;
      this.cur = [settings.main, DEFAULT_P2];
      this.setFocus('menu');
      return;
    }
    if (this.mode === 'local' && (this.locked[0] || this.locked[1])) {
      if (this.locked[1]) this.locked[1] = false; else this.locked[0] = false;
      this.refresh();
      return;
    }
    if (this.mode === 'practice' && this.practiceStage === 1) {
      if (this.locked[1]) this.locked[1] = false;
      else { this.practiceStage = 0; this.locked[0] = false; this.setFocus('grid'); }
      this.refresh();
      return;
    }
    const wasPick = this.mode === 'pickMain';
    this.mode = 'title';
    this.locked = [false, false];
    this.menuIdx = wasPick ? 1 : 0;
    this.setFocus(wasPick ? 'menu' : 'kombat');
  }

  activateMenu() {
    const items = this.focus === 'menu' ? TITLE_MENU : KOMBAT_MENU;
    const item = items[this.menuIdx];
    audio.ui(item === 'BACK' ? 'back' : 'confirm');
    switch (item) {
      case 'KOMBAT': this.menuIdx = 0; this.setFocus('kombat'); break;
      case 'CHARACTER SELECT': this.mode = 'pickMain'; this.locked = [false, false]; this.setFocus('grid'); break;
      case 'OPTIONS': this.scene.start('Options'); break;
      case 'EXTRAS': this.scene.start('Extras'); break;
      case 'QUIT': this.quit(); break;
      case 'PRACTICE VS CPU':
        this.mode = 'practice'; this.practiceStage = 0; this.locked = [false, false];
        this.cur = [settings.main, (settings.main + 11) % ROSTER.length];
        this.setFocus('grid'); break;
      case 'LOCAL 2 PLAYER':
        this.mode = 'local'; this.locked = [false, false];
        this.cur = [settings.main, DEFAULT_P2 === settings.main ? DEFAULT_P1 : DEFAULT_P2];
        this.setFocus('grid'); break;
      case 'CREATE ONLINE ROOM': void this.goOnline(); break;
      case 'JOIN ONLINE ROOM': void this.joinByCode(); break;
      case 'BACK': this.menuIdx = 0; this.setFocus('menu'); break;
    }
  }

  quit() {
    const t = text(this, 640, 330, 'THANKS FOR PLAYING!\nYou can close this tab now.', 34, '#f2c76a', 700).setOrigin(0.5).setAlign('center').setDepth(50).setStroke('#120404', 6);
    this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 600, onComplete: () => t.destroy() });
    try { window.close(); } catch { /* most browsers block this */ }
  }

  startLocalFight() {
    this.starting = true;
    this.time.delayedCall(800, () => {
      this.scene.start('Fight', { mode: this.mode === 'practice' ? 'practice' : 'local', fids: [this.cur[0], this.cur[1]] });
    });
  }

  // ------------------------------------------------------------ online
  async joinByCode() {
    const v = await promptText({ title: 'Join a room', text: 'Paste the invite link or type the 5-letter room code.', placeholder: 'ABCDE or https://...', ok: 'Join', maxLength: 200 });
    if (!v) return;
    const m = v.match(/room=([A-Za-z0-9]+)/) ?? v.match(/^\s*([A-Za-z0-9]{4,8})\s*$/);
    if (!m) { toast('That does not look like a room code.'); return; }
    await this.goOnline(m[1].toUpperCase());
  }

  async goOnline(room?: string) {
    let name = account.user?.username ?? null;
    if (!name) name = await askName();
    if (!name) {
      if (room) { const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u.toString()); }
      return;
    }
    const n = newNet();
    toast(room ? 'Joining room...' : 'Creating room...', 1200);
    try {
      await n.connect(name, room);
    } catch (e) {
      toast((e as Error).message, 3500);
      dropNet();
      return;
    }
    this.enterOnline();
  }

  enterOnline() {
    const n = net;
    if (!n) { this.mode = 'title'; this.setFocus('menu'); return; }
    this.mode = 'online';
    this.renderAccountChip();
    this.room = n.room;
    this.setFocus('grid');
    const lobby = el('', 'lobby');
    this.centerDom = addDom(this, 640, 318, lobby).setDepth(25);
    lobby.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.dataset.copy !== undefined) void copyText(n.inviteLink()).then((ok) => toast(ok ? 'Invite link copied! Paste it in Discord.' : n.inviteLink(), 2600));
      if (t.dataset.leave !== undefined) { this.handleKey('Escape'); if (this.mode === 'online') this.handleKey('Escape'); }
    });
    const render = () => this.renderLobby(lobby);
    const off = n.on((m: ServerMsg) => {
      if (m.t === 'room') {
        this.room = m.room;
        const me = n.me();
        if (me && me.role !== 'spec' && !me.ready) this.cur[me.role === 'p1' ? 0 : 1] = me.fighter;
        render();
        this.refresh();
      } else if (m.t === 'start') {
        this.starting = true;
        this.scene.start('Fight', { mode: 'online', fids: m.fids, names: m.names, ids: m.ids });
      } else if (m.t === 'error') {
        toast(m.msg, 3500);
        if (n.closed) { dropNet(); this.mode = 'title'; this.room = null; this.renderAccountChip(); this.setFocus('menu'); }
      }
    });
    this.unsub.push(() => { off(); });
    if (n.room?.phase === 'fight') {
      // We joined while a match is running: watch it.
      this.time.delayedCall(10, () => n.room && this.scene.start('Fight', { mode: 'online', spectateJoin: true }));
    }
    render();
    this.refresh();
  }

  renderLobby(box: HTMLDivElement) {
    const n = net;
    const r = this.room;
    if (!n || !r) return;
    const me = n.me();
    const tag = (role: string) => role === 'spec' ? '<span class="tag spec">WATCHING</span>' : `<span class="tag ${role}">${role.toUpperCase()}</span>`;
    const players = r.members.filter((m) => m.role !== 'spec');
    const specs = r.members.filter((m) => m.role === 'spec').sort((a, b) => a.queue - b.queue);
    const li = (m: typeof r.members[number]) => `<li class="${m.id === n.id ? 'me' : ''}"><span>${escapeHtml(m.name)}${m.account ? ' <span style="color:#f2c76a">★</span>' : ''}</span><span>${m.ready ? '<span class="tag ready">READY</span> ' : ''}${m.role === 'spec' ? `<span class="tag spec">#${m.queue} IN LINE</span>` : tag(m.role)}</span></li>`;
    let status = '';
    if (!me) status = 'Connecting...';
    else if (players.length < 2) status = 'Waiting for a challenger. Share the invite link!';
    else if (me.role === 'spec') status = `You're #${me.queue} in line. Winner stays on!`;
    else if (me.ready) status = 'Locked in. Waiting for the other player... (Esc to change)';
    else status = 'Pick your Moe and press Enter to lock in.';
    const h2h = r.h2h && players.length === 2
      ? `<div class="row" style="justify-content:center;gap:10px"><span class="act" style="font-size:20px">Head to head</span><span class="act" style="font-size:24px;color:#ff6a5a">${r.h2h.p1Wins}</span><span class="or">-</span><span class="act" style="font-size:24px;color:#6a9aff">${r.h2h.p2Wins}</span></div>`
      : '';
    box.innerHTML = `
      <div class="code"><span class="act">Room ${escapeHtml(r.code)}</span><span class="row" style="gap:6px"><button class="btn hot" data-copy>Copy invite link</button><button class="btn" data-leave>Leave</button></span></div>
      <div class="link">${escapeHtml(n.inviteLink())}</div>
      <ul>${players.map(li).join('')}${specs.map(li).join('')}</ul>
      ${h2h}
      <div class="status">${escapeHtml(status)}</div>`;
  }

  // ------------------------------------------------------------ loop
  update(_t: number, dt: number) {
    for (const side of [0, 1] as const) {
      const d = this.demo[side];
      d.t++;
      if (d.state === 'taunt' && d.t > 60) { d.state = 'idle'; d.t = 0; }
      const v = this.views[side];
      const visible = side === 0 || this.mode !== 'pickMain';
      v.setVisible(visible);
      v.update(d, side === 0 ? 235 : 1045, 640, 640, dt);
    }
  }
}

export { FONT };
