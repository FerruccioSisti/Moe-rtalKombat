// The fight. Local / practice: runs the sim here. Online: renders the server's snapshots
// (jitter-buffered) and only sends inputs. Sounds and effects come from the sim's game events,
// so in online matches everyone hears the same thing at the same moment.
import Phaser from 'phaser';
import { ROSTER } from '../../shared/fighters';
import { createMatch, stepMatch, clockSeconds } from '../../shared/sim/match';
import { createCpu, cpuInput, type CpuBrain } from '../../shared/sim/cpu';
import type { MatchState, GameEvent } from '../../shared/sim/types';
import { TICK_MS, FLOOR_Y } from '../../shared/constants';
import { FighterView } from '../render/fighterView';
import { Effects } from '../render/effects';
import { portraitKey, text, goldImage, fitPortrait } from '../render/art';
import { input } from '../input';
import { audio } from '../audio';
import { settings, saveSettings } from '../settings';
import { practiceOverlay, moetalityCaps, el, addDom } from '../ui/keycaps';
import { toast } from '../ui/overlay';
import { net, dropNet } from '../net';
import type { ServerMsg } from '../../shared/protocol';

type Mode = 'local' | 'practice' | 'online';
interface FightData { mode: Mode; fids?: [number, number]; names?: [string, string]; ids?: [string, string]; spectateJoin?: boolean }

export class FightScene extends Phaser.Scene {
  mode: Mode = 'local';
  state: MatchState | null = null;
  fids: [number, number] = [0, 11];
  playerNames: [string, string] = ['', ''];
  mySlot: 0 | 1 | -1 = 0;
  cpu: CpuBrain | null = null;
  acc = 0;
  playAcc = 0;
  buffering = true;
  paused = false;
  views: FighterView[] = [];
  fx!: Effects;
  hud!: Phaser.GameObjects.Graphics;
  timerText!: Phaser.GameObjects.Text;
  nameTexts: Phaser.GameObjects.Text[] = [];
  specialTexts: Phaser.GameObjects.Text[] = [];
  winIcons: Phaser.GameObjects.Image[][] = [];
  portraits: Phaser.GameObjects.Image[] = [];
  announceObjs: Phaser.GameObjects.GameObject[] = [];
  announceDom: Phaser.GameObjects.DOMElement | null = null;
  helpDom: Phaser.GameObjects.DOMElement | null = null;
  pauseObjs: Phaser.GameObjects.GameObject[] = [];
  pauseIdx = 0;
  resultObjs: Phaser.GameObjects.GameObject[] = [];
  resultIdx = 0;
  shownHp: [number, number] = [1, 1];
  kickToggle = false;
  infoText!: Phaser.GameObjects.Text;
  private unsub: (() => void)[] = [];
  private leaving = false;
  private escArmed = 0;
  /** Fixed camera for HUD / announcer / menus (depth >= UI_DEPTH); the main camera zooms and shakes. */
  private uiCam: Phaser.Cameras.Scene2D.Camera | null = null;

  constructor() { super('Fight'); }

  init(d: FightData) {
    this.mode = d.mode;
    this.fids = d.fids ?? [0, 11];
    this.playerNames = d.names ?? ['', ''];
    this.state = null;
    this.cpu = null;
    this.acc = 0;
    this.playAcc = 0;
    this.buffering = true;
    this.paused = false;
    this.views = [];
    this.nameTexts = [];
    this.specialTexts = [];
    this.winIcons = [];
    this.portraits = [];
    this.announceObjs = [];
    this.announceDom = null;
    this.helpDom = null;
    this.pauseObjs = [];
    this.resultObjs = [];
    this.leaving = false;
    this.escArmed = 0;
    this.shownHp = [1, 1];
    this.mySlot = 0;
    if (d.mode === 'online') {
      const id = net?.id;
      this.mySlot = d.ids ? (d.ids[0] === id ? 0 : d.ids[1] === id ? 1 : -1) : -1;
      if (net) net.snaps = [];
    }
  }

  create() {
    this.add.image(640, 360, 'bg').setDepth(0);
    this.fx = new Effects(this);
    audio.playMusic('fight');
    audio.duck(false);

    if (this.mode !== 'online') {
      this.state = createMatch(this.fids[0], this.fids[1]);
      if (this.mode === 'practice') this.cpu = createCpu(settings.cpuLevel);
    }
    this.buildFighters();
    this.buildHud();

    if (this.mode === 'practice' && settings.showPracticeHelp) this.showHelp(true);
    this.unsub.push(input.onKey((code) => this.onKey(code)));
    if (this.mode === 'online' && net) {
      const n = net;
      this.unsub.push(n.on((m: ServerMsg) => this.onNet(m)));
    }
    document.body.classList.add('in-fight');
    this.uiCam = null;
    this.events.once('shutdown', () => { document.body.classList.remove('in-fight'); this.unsub.forEach((u) => u()); this.unsub = []; input.clear(); audio.duck(false); });
    input.clear();
  }

  buildFighters() {
    this.views.forEach((v) => v.destroy());
    this.views = [new FighterView(this, this.fids[0], 1), new FighterView(this, this.fids[1], 1)];
    this.views.forEach((v, i) => v.setDepth(10 + i));
  }

  // ------------------------------------------------------------------ HUD
  buildHud() {
    this.hud = this.add.graphics().setDepth(50);
    const lock = this.add.image(640, 24, 'lockup').setDepth(52);
    lock.setScale(32 / lock.height);
    this.add.rectangle(640, 74, 76, 50, 0x0e0a0b, 0.92).setStrokeStyle(2, 0x9a7432).setDepth(51);
    this.timerText = text(this, 640, 74, '99', 46, '#f4ead8', 700).setOrigin(0.5).setDepth(52);
    for (const side of [0, 1] as const) {
      const px = side === 0 ? 34 : 1246;
      this.add.rectangle(px, 58, 56, 48, 0x120a0a).setStrokeStyle(2, side === 0 ? 0xff3a2a : 0x3a7aff).setDepth(51);
      const pic = fitPortrait(this.add.image(px, 58, 'select', portraitKey(this.fids[side])).setDepth(52), px, 58, 52, 44);
      if (side === 1) pic.setFlipX(true);
      this.portraits.push(pic);
      const nx = side === 0 ? 70 : 1210;
      this.nameTexts.push(text(this, nx, 92, '', 24, '#f4ead8', 600).setOrigin(side === 0 ? 0 : 1, 0.5).setDepth(52).setShadow(0, 0, '#000', 4));
      this.specialTexts.push(text(this, nx, 116, '', 17, '#f2c76a', 600).setOrigin(side === 0 ? 0 : 1, 0.5).setDepth(52).setShadow(0, 0, '#000', 4));
      const icons: Phaser.GameObjects.Image[] = [];
      for (let k = 0; k < 2; k++) {
        const ix = side === 0 ? 575 - k * 26 : 705 + k * 26;
        const ic = this.add.image(ix, 92, 'emblem256').setDepth(52);
        ic.setScale(22 / ic.height);
        icons.push(ic);
      }
      this.winIcons.push(icons);
    }
    this.infoText = text(this, 640, 706, '', 18, '#c9b79a', 500).setOrigin(0.5).setDepth(52);
    this.refreshNames();
  }

  refreshNames() {
    for (const side of [0, 1] as const) {
      const f = ROSTER[this.fids[side]];
      let s = f.name.toUpperCase();
      if (this.mode === 'online' && this.playerNames[side]) s += `  ·  ${this.playerNames[side]}`;
      if (this.mode === 'practice' && side === 1) s += '  ·  CPU';
      this.nameTexts[side].setText(s);
      this.nameTexts[side].setScale(Math.min(1, 470 / Math.max(1, this.nameTexts[side].width)));
      fitPortrait(this.portraits[side].setFrame(portraitKey(this.fids[side])), side === 0 ? 34 : 1246, 58, 52, 44);
    }
  }

  drawHud(s: MatchState, dt: number) {
    const g = this.hud;
    g.clear();
    this.timerText.setText(String(clockSeconds(s)));
    this.timerText.setColor(clockSeconds(s) <= 10 && s.phase === 'fight' ? '#ff7a2e' : '#f4ead8');
    for (const side of [0, 1] as const) {
      const f = s.fighters[side];
      const ratio = Math.max(0, f.hp / f.maxHp);
      this.shownHp[side] += (ratio - this.shownHp[side]) * Math.min(1, dt / 350);
      if (this.shownHp[side] < ratio) this.shownHp[side] = ratio;
      const W = 480, H = 24, y = 46;
      const x0 = side === 0 ? 70 : 1210 - W;
      g.fillStyle(0x000000, 0.7);
      g.fillRect(x0 - 3, y - 3, W + 6, H + 6);
      g.lineStyle(2, 0x9a7432, 1);
      g.strokeRect(x0 - 3, y - 3, W + 6, H + 6);
      g.fillStyle(0x2a0808, 1);
      g.fillRect(x0, y, W, H);
      // trailing damage
      const tw = W * this.shownHp[side];
      g.fillStyle(0xc02010, 1);
      if (side === 0) g.fillRect(x0 + W - tw, y, tw, H); else g.fillRect(x0, y, tw, H);
      const fw = W * ratio;
      const col = ratio > 0.5 ? 0xe8b04a : ratio > 0.25 ? 0xff9a2e : 0xff4a2a;
      g.fillStyle(col, 1);
      if (side === 0) g.fillRect(x0 + W - fw, y, fw, H); else g.fillRect(x0, y, fw, H);
      g.fillStyle(0xffffff, 0.25);
      if (side === 0) g.fillRect(x0 + W - fw, y + 2, fw, 6); else g.fillRect(x0, y + 2, fw, 6);
      // special meter
      const sp = ROSTER[f.fid].special;
      const ready = f.cooldown <= 0 && f.specialLock <= 0;
      const mw = 150;
      const mx = side === 0 ? 70 : 1210 - mw;
      const frac = f.specialLock > 0 ? 0 : 1 - Math.min(1, f.cooldown / Math.max(1, sp.cooldown));
      g.fillStyle(0x000000, 0.6);
      g.fillRect(mx, 128, mw, 6);
      g.fillStyle(ready ? 0xff7a2e : 0x7a5a30, 1);
      if (side === 0) g.fillRect(mx, 128, mw * frac, 6); else g.fillRect(mx + mw * (1 - frac), 128, mw * frac, 6);
      let label = `${sp.name.toUpperCase()}${ready ? '  READY' : ''}`;
      if (f.specialLock > 0) label = 'SPECIAL STOLEN!';
      if (f.stolen >= 0) label = `BORROWED: ${ROSTER[f.stolen].special.name.toUpperCase()}`;
      if (f.buff > 0) label += '  ·  RAGE';
      this.specialTexts[side].setText(label);
      this.specialTexts[side].setColor(f.specialLock > 0 ? '#ff6a5a' : ready ? '#ffb070' : '#a8977c');
      this.winIcons[side].forEach((ic, k) => { ic.setAlpha(f.wins > k ? 1 : 0.22); ic.setTint(f.wins > k ? 0xffffff : 0x666666); });
    }
  }

  // ------------------------------------------------------------------ announcer
  announce(e: Extract<GameEvent, { k: 'announce' }>) {
    this.announceObjs.forEach((o) => o.destroy());
    this.announceObjs = [];
    this.announceDom?.destroy();
    this.announceDom = null;
    const style = e.style ?? 'info';
    const big = style === 'fight' || style === 'ko' || style === 'moetality' || style === 'perfect';
    const size = style === 'win' ? 84 : style === 'info' ? 60 : big ? 130 : 100;
    const y = style === 'info' ? 210 : 300;
    const objs: Phaser.GameObjects.GameObject[] = [];
    if (style === 'round' || style === 'win' || style === 'moetality' || style === 'perfect') {
      const em = this.add.image(640, y, 'emblem').setDepth(70).setAlpha(0);
      em.setScale((size * 2.1) / em.height);
      this.tweens.add({ targets: em, alpha: 0.35, scale: em.scale * 1.08, duration: 400 });
      objs.push(em);
    }
    const img = goldImage(this, 640, y, e.text, size).setDepth(71);
    const maxW = 1180;
    const base = Math.min(1, maxW / img.width);
    img.setScale(base * 1.6).setAlpha(0);
    this.tweens.add({ targets: img, scale: base, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    objs.push(img);
    if (e.sub && style !== 'window') {
      const sub = text(this, 640, y + size * 0.55, e.sub, 34, '#f4ead8', 600).setOrigin(0.5).setDepth(71).setShadow(0, 0, '#000', 8);
      objs.push(sub);
    }
    if (style === 'window' && this.state) {
      const w = this.state.matchWinner;
      const player: 'p1' | 'p2' = this.mode === 'local' && w === 1 ? 'p2' : 'p1';
      const mine = this.mode === 'online' ? this.mySlot === w : this.mode === 'practice' ? w === 0 : true;
      const html = mine
        ? `<div class="card moe" style="padding:10px 16px;gap:6px;align-items:center"><p class="act">Moetality</p><div class="row">${moetalityCaps(player, 'md', this.mode !== 'local')}</div></div>`
        : `<div class="card moe" style="padding:10px 16px;align-items:center"><p class="act">Brace yourself...</p></div>`;
      this.announceDom = addDom(this, 640, y + 110, el(html)).setDepth(72);
    }
    const life = style === 'round' ? 1150 : style === 'fight' ? 900 : style === 'ko' ? 1300 : style === 'time' ? 1200
      : style === 'window' ? 4500 : style === 'perfect' ? 1100 : style === 'info' ? 2400 : 2600;
    this.time.delayedCall(life, () => {
      for (const o of objs) {
        if (!o.active) continue;
        this.tweens.add({ targets: o, alpha: 0, duration: 250, onComplete: () => o.destroy() });
      }
      if (style === 'window') { this.announceDom?.destroy(); this.announceDom = null; }
    });
    this.announceObjs = objs;
  }

  // ------------------------------------------------------------------ events -> effects + sound
  handleEvents(s: MatchState) {
    for (const e of s.events) {
      switch (e.k) {
        case 'hit': {
          const attacker = s.fighters[e.by];
          const color = ROSTER[attacker.fid].special.color;
          this.fx.hit(e.x, e.y, e.big || e.crit, e.crit ? color : 0xffd27a);
          if (e.crit) { audio.play('sfx/hitspark_crit'); audio.play('sfx/hit_heavy', { vol: 0.8 }); }
          else if (e.kick) { this.kickToggle = !this.kickToggle; audio.play(this.kickToggle ? 'sfx/kick_hit' : e.big ? 'sfx/hit_heavy' : 'sfx/hit_light'); }
          else audio.play(e.big ? 'sfx/hit_heavy' : 'sfx/hit_light');
          break;
        }
        case 'block': this.fx.block(e.x, e.y); audio.play('sfx/block'); break;
        case 'whoosh': audio.play(e.heavy ? 'sfx/whoosh_heavy' : 'sfx/whoosh_light'); break;
        case 'jump': audio.play('sfx/jump'); break;
        case 'land': audio.play('sfx/land'); break;
        case 'shake': this.cameras.main.shake(90 + e.amt * 15, e.amt * 0.0016); break;
        case 'ko':
          audio.play('sfx/ko');
          this.cameras.main.flash(120, 255, 240, 220);
          this.tweens.add({ targets: this.cameras.main, zoom: 1.08, duration: 300, yoyo: true, hold: 500, ease: 'Sine.easeInOut' });
          break;
        case 'special': {
          const f = s.fighters[e.who];
          audio.fighterSound(e.fid, 'special');
          audio.voice(f.fid);
          this.fx.floatText(f.x, f.y - 250, e.name.toUpperCase(), '#ffb070', 30);
          break;
        }
        case 'combo':
          if (e.n >= 3) this.fx.floatText(e.who === 0 ? 220 : 1060, 190, `${e.n} HIT COMBO`, '#f2c76a', 40);
          break;
        case 'taunt': {
          const f = s.fighters[e.who];
          audio.fighterSound(f.fid, 'taunt');
          const cfg = ROSTER[f.fid];
          if (cfg.taunt.style === 'glasses') {
            const v = this.views[e.who];
            this.time.delayedCall(250, () => this.fx.glint(f.x + f.facing * 12, v.root.y - 205, cfg.id === 'zein' ? 0x5cff7a : 0xffffff));
          }
          this.bubble(f.x, f.y - 260, cfg.taunt.line);
          break;
        }
        case 'counter': audio.play('sfx/hitspark_crit'); this.fx.floatText(s.fighters[e.who].x, s.fighters[e.who].y - 250, 'COUNTER!', '#ffd27a', 40); break;
        case 'freeze': this.fx.floatText(s.fighters[e.who].x, s.fighters[e.who].y - 240, 'FROZEN!', '#9fe0ff', 34); break;
        case 'pull': this.fx.floatText(s.fighters[e.who].x, s.fighters[e.who].y - 250, "C'MERE!", '#f2c76a', 40); break;
        case 'steal': this.fx.floatText(s.fighters[e.who].x, s.fighters[e.who].y - 250, 'STOLEN!', '#c49aff', 40); break;
        case 'slam': this.fx.slam(e.x); break;
        case 'burst': this.fx.burst(e.x, e.y, e.color); break;
        case 'rage': this.fx.rage(s.fighters[e.who].x, s.fighters[e.who].y - 100); this.fx.floatText(s.fighters[e.who].x, s.fighters[e.who].y - 250, 'RAGE MODE!', '#ff4a3a', 40); break;
        case 'ouch': this.fx.floatText(s.fighters[e.who].x, s.fighters[e.who].y - 230, 'OUCH!', '#ffffff', 44); break;
        case 'clash': this.fx.clash(e.x, e.y); audio.play('sfx/block'); break;
        case 'moetality': {
          const W = s.fighters[e.who], L = s.fighters[1 - e.who];
          const cfg = ROSTER[e.fid];
          audio.duck(false);
          audio.fighterSound(e.fid, 'moetality');
          this.fx.moetality(cfg.moetality.kind, this.views[e.who], this.views[1 - e.who], W, L, cfg.moetality.color);
          this.time.delayedCall(1200, () => this.fx.floatText(640, 250, cfg.moetality.line, '#f4ead8', 28));
          break;
        }
        case 'announce':
          this.announce(e);
          switch (e.style) {
            case 'round':
              audio.announce('round');
              audio.voice(s.fighters[0].fid, 1.9);
              audio.voice(s.fighters[1].fid, 2.6);
              break;
            case 'fight': audio.announce('fight'); break;
            case 'time': audio.announce('time_up'); break;
            case 'perfect': audio.announce('perfect'); break;
            case 'window': audio.announce('finish'); audio.duck(true); break;
            case 'moetality': audio.announce('moetality'); break;
            case 'win': {
              audio.announce('victory');
              const w = s.roundWinner === 0 || s.roundWinner === 1 ? s.roundWinner : s.matchWinner;
              if (w === 0 || w === 1) audio.voice(s.fighters[w].fid, 1.4);
              break;
            }
          }
          break;
      }
    }
    if (s.phase !== 'finish') audio.duck(false);
  }

  bubble(x: number, y: number, line: string) {
    const t = text(this, x, y, line, 24, '#1a0806', 600).setOrigin(0.5).setDepth(61);
    const bg = this.add.rectangle(x, y, t.width + 24, t.height + 6, 0xfff4cf, 0.95).setStrokeStyle(2, 0x9a7432).setDepth(60);
    this.time.delayedCall(1300, () => { t.destroy(); bg.destroy(); });
  }

  // ------------------------------------------------------------------ input / menus
  onKey(code: string) {
    if (this.resultObjs.length) { this.resultKey(code); return; }
    if (this.paused) { this.pauseKey(code); return; }
    if (code === 'KeyH' && this.mode === 'practice') {
      settings.showPracticeHelp = !this.helpDom;
      saveSettings();
      this.showHelp(!this.helpDom);
      return;
    }
    if (code === 'Escape') {
      if (this.mode === 'online') {
        if (this.escArmed > 0) { this.leaveOnline(); return; }
        this.escArmed = 120;
        toast(this.mySlot >= 0 ? 'Press Esc again to forfeit and leave' : 'Press Esc again to leave the room', 2000);
        return;
      }
      this.openPause();
    }
  }

  showHelp(on: boolean) {
    this.helpDom?.destroy();
    this.helpDom = null;
    if (on) this.helpDom = addDom(this, 180, 505, el(practiceOverlay(), 'practice-ov')).setDepth(80);
  }

  menuList(items: string[], idx: number, y0: number, objs: Phaser.GameObjects.GameObject[], onPick: (i: number) => void) {
    items.forEach((label, i) => {
      const t = text(this, 640, y0 + i * 48, label, i === idx ? 42 : 34, i === idx ? '#f2c76a' : '#e8dcc8', 600).setOrigin(0.5).setDepth(91).setScrollFactor(0);
      t.setInteractive({ useHandCursor: true });
      t.on('pointerdown', () => onPick(i));
      objs.push(t);
    });
  }

  openPause() {
    if (this.paused) return;
    this.paused = true;
    this.pauseIdx = 0;
    audio.ui('back');
    this.renderPause();
  }
  renderPause() {
    this.pauseObjs.forEach((o) => o.destroy());
    this.pauseObjs = [];
    this.pauseObjs.push(this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6).setDepth(90).setScrollFactor(0));
    this.pauseObjs.push(goldImage(this, 640, 220, 'PAUSED', 90).setDepth(91).setScrollFactor(0));
    this.menuList(['RESUME', 'RESTART', 'CHARACTER SELECT', 'MAIN MENU'], this.pauseIdx, 320, this.pauseObjs, (i) => { this.pauseIdx = i; this.pauseKey('Enter'); });
  }
  pauseKey(code: string) {
    if (code === 'ArrowUp' || code === 'KeyW') { this.pauseIdx = (this.pauseIdx + 3) % 4; audio.ui('move'); this.renderPause(); }
    else if (code === 'ArrowDown' || code === 'KeyS') { this.pauseIdx = (this.pauseIdx + 1) % 4; audio.ui('move'); this.renderPause(); }
    else if (code === 'Escape') { this.closePause(); }
    else if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
      audio.ui('confirm');
      if (this.pauseIdx === 0) this.closePause();
      else if (this.pauseIdx === 1) this.scene.restart({ mode: this.mode, fids: this.fids });
      else if (this.pauseIdx === 2) this.scene.start('Select', { mode: this.mode });
      else this.scene.start('Select', { mode: 'title' });
    }
  }
  closePause() {
    this.paused = false;
    this.pauseObjs.forEach((o) => o.destroy());
    this.pauseObjs = [];
    input.clear();
  }

  showResults() {
    if (this.resultObjs.length) return;
    this.resultIdx = 0;
    this.renderResults();
  }
  renderResults() {
    this.resultObjs.forEach((o) => o.destroy());
    this.resultObjs = [];
    this.resultObjs.push(this.add.rectangle(640, 470, 520, 220, 0x0e0a0b, 0.85).setStrokeStyle(2, 0x9a7432).setDepth(90));
    this.menuList(['REMATCH', 'CHARACTER SELECT', 'MAIN MENU'], this.resultIdx, 410, this.resultObjs, (i) => { this.resultIdx = i; this.resultKey('Enter'); });
  }
  resultKey(code: string) {
    if (code === 'ArrowUp' || code === 'KeyW') { this.resultIdx = (this.resultIdx + 2) % 3; audio.ui('move'); this.renderResults(); }
    else if (code === 'ArrowDown' || code === 'KeyS') { this.resultIdx = (this.resultIdx + 1) % 3; audio.ui('move'); this.renderResults(); }
    else if (code === 'Escape') { audio.ui('back'); this.scene.start('Select', { mode: this.mode }); }
    else if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
      audio.ui('confirm');
      if (this.resultIdx === 0) this.scene.restart({ mode: this.mode, fids: this.fids });
      else if (this.resultIdx === 1) this.scene.start('Select', { mode: this.mode });
      else this.scene.start('Select', { mode: 'title' });
    }
  }

  // ------------------------------------------------------------------ online
  onNet(m: ServerMsg) {
    if (m.t === 'room') {
      if (m.room.phase === 'lobby' && !this.leaving) {
        this.leaving = true;
        this.time.delayedCall(this.state?.over ? 300 : 1500, () => this.scene.start('Select', { mode: 'online' }));
      }
    } else if (m.t === 'start') {
      // A new match started while we were still here (spectator rejoin).
      this.scene.restart({ mode: 'online', fids: m.fids, names: m.names, ids: m.ids });
    } else if (m.t === 'end') {
      if (m.reason === 'forfeit') toast('Opponent left the match. Win by forfeit!', 3000);
      if (m.record) {
        const r = m.record;
        toast(`Head to head: ${r.winner.username} ${r.h2h[0]} - ${r.h2h[1]} ${r.loser.username}`, 4000);
      }
    } else if (m.t === 'error' && net?.closed) {
      toast('Disconnected from the server.', 3000);
      dropNet();
      this.scene.start('Select', { mode: 'title' });
    }
  }

  leaveOnline() {
    dropNet();
    this.scene.start('Select', { mode: 'title' });
  }

  // ------------------------------------------------------------------ main loop
  /** Send each object to exactly one camera: world objects to the main camera, HUD to the UI camera. */
  private routeCameras() {
    if (!this.uiCam) {
      this.uiCam = this.cameras.add(0, 0, 1280, 720, false, 'ui');
    }
    const main = this.cameras.main.id, ui = this.uiCam.id;
    for (const go of this.children.list as (Phaser.GameObjects.GameObject & { depth: number })[]) {
      go.cameraFilter = go.depth >= 50 ? main : ui;
    }
  }

  update(_t: number, dtRaw: number) {
    this.routeCameras();
    const dt = Math.min(dtRaw, 100);
    if (this.escArmed > 0) this.escArmed--;
    if (this.mode === 'online') this.updateOnline(dt);
    else this.updateLocal(dt);
    const s = this.state;
    if (!s) return;
    this.render(s, dt);
  }

  updateLocal(dt: number) {
    const s = this.state!;
    if (this.paused) return;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= TICK_MS && steps < 5) {
      this.acc -= TICK_MS;
      steps++;
      const p1 = input.sample(settings.bindings.p1, this.mode === 'practice');
      const p2 = this.mode === 'practice' ? cpuInput(s, 1, this.cpu!) : input.sample(settings.bindings.p2, false);
      input.endFrame();
      stepMatch(s, [p1, p2]);
      this.handleEvents(s);
    }
    if (steps === 5) this.acc = 0;
    if (s.over) this.showResults();
  }

  updateOnline(dt: number) {
    const n = net;
    if (!n) return;
    // Send our input at 60 Hz.
    this.acc += dt;
    let steps = 0;
    while (this.acc >= TICK_MS && steps < 5) {
      this.acc -= TICK_MS;
      steps++;
      if (this.mySlot >= 0) n.sendInput(input.sample(settings.bindings.p1, true));
      input.endFrame();
    }
    if (steps === 5) this.acc = 0;
    // Play server snapshots from a small jitter buffer (2-3 ticks behind).
    const q = n.snaps;
    if (this.buffering) {
      if (q.length >= 3) { this.buffering = false; this.playAcc = 0; }
      else return;
    }
    this.playAcc += dt;
    let play = Math.floor(this.playAcc / TICK_MS);
    this.playAcc -= play * TICK_MS;
    if (q.length > 8) play += q.length - 4; // fell behind: catch up
    while (play-- > 0 && q.length) {
      const st = q.shift()!;
      const first = !this.state;
      this.state = st;
      if (first || st.fighters[0].fid !== this.fids[0] || st.fighters[1].fid !== this.fids[1]) {
        this.fids = [st.fighters[0].fid, st.fighters[1].fid];
        this.views.forEach((v, i) => v.setFighter(this.fids[i]));
        this.refreshNames();
      }
      this.handleEvents(st);
    }
    if (!q.length) { this.buffering = true; }
    const me = n.me();
    this.infoText.setText(this.mySlot < 0 ? `SPECTATING${me && me.queue ? `  ·  YOU'RE #${me.queue} IN LINE` : ''}` : `PING ${Math.round(n.rtt)} MS`);
  }

  render(s: MatchState, dt: number) {
    for (const i of [0, 1] as const) {
      const f = s.fighters[i];
      this.views[i].update(f, f.x, f.y, FLOOR_Y, dt);
      // the fighter in front is the one attacking
      this.views[i].setDepth(f.state === 'attack' || f.state === 'special' ? 12 : 10 + i);
    }
    this.fx.drawProjectiles(s.projs, s.fighters, dt);
    this.drawHud(s, dt);
  }
}
