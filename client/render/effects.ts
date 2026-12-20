// Projectiles, hit sparks and the Moetality finishers.
import Phaser from 'phaser';
import type { Projectile, FighterState } from '../../shared/sim/types';
import type { MoetalityKind } from '../../shared/fighters/types';
import { FLOOR_Y } from '../../shared/constants';
import { ROSTER } from '../../shared/fighters';
import { FighterView, shade } from './fighterView';
import { audio } from '../audio';
import { text, headKey } from './art';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

export class Effects {
  scene: Phaser.Scene;
  g: Phaser.GameObjects.Graphics;
  private sparks: Emitter;
  private flashes: Emitter;
  private stars: Emitter;
  private bills: Emitter;
  private shards: Emitter;
  private flames: Emitter;
  private smoke: Emitter;
  private confetti: Emitter;
  private clock = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.g = scene.add.graphics().setDepth(30);
    const mk = (tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = 40) =>
      scene.add.particles(0, 0, tex, { emitting: false, ...cfg }).setDepth(depth);
    this.sparks = mk('streak', { speed: { min: 250, max: 650 }, lifespan: 260, scale: { start: 1.1, end: 0 }, rotate: { onEmit: (p) => Phaser.Math.RadToDeg(Math.atan2(p!.velocityY, p!.velocityX)) }, blendMode: 'ADD' });
    this.flashes = mk('soft', { speed: 0, lifespan: 160, scale: { start: 2.5, end: 5 }, alpha: { start: 0.9, end: 0 }, blendMode: 'ADD' });
    this.stars = mk('star', { speed: { min: 80, max: 260 }, lifespan: 500, scale: { start: 1, end: 0.2 }, rotate: { min: 0, max: 360 }, gravityY: 300 });
    this.bills = mk('bill', { speed: { min: 150, max: 520 }, lifespan: 1600, scale: { min: 0.7, max: 1.2 }, rotate: { start: 0, end: 540 }, gravityY: 380, alpha: { start: 1, end: 0.6 } }, 45);
    this.shards = mk('shard', { speed: { min: 200, max: 600 }, lifespan: 1100, scale: { min: 0.8, max: 2 }, rotate: { start: 0, end: 720 }, gravityY: 900 }, 45);
    this.flames = mk('soft', { speed: { min: 20, max: 90 }, angle: { min: 250, max: 290 }, lifespan: 600, scale: { start: 1.6, end: 0.2 }, alpha: { start: 0.9, end: 0 }, tint: [0xffe066, 0xff7a2e, 0xff3010], blendMode: 'ADD', gravityY: -200 }, 44);
    this.smoke = mk('soft', { speed: { min: 10, max: 50 }, angle: { min: 250, max: 290 }, lifespan: 1400, scale: { start: 1.5, end: 4 }, alpha: { start: 0.45, end: 0 }, tint: 0x3a3030, gravityY: -60 }, 43);
    this.confetti = mk('ember', { speed: { min: 200, max: 700 }, lifespan: 1800, scale: { min: 1, max: 2.2 }, gravityY: 600, tint: [0xff5a1f, 0xf2c76a, 0x5cff7a, 0x66c8ff, 0xb070ff, 0xffffff] }, 45);
  }

  hit(x: number, y: number, big: boolean, color = 0xffd27a) {
    this.sparks.setParticleTint(color);
    this.sparks.explode(big ? 16 : 8, x, y);
    this.flashes.setParticleTint(big ? 0xfff0c0 : 0xffffff);
    this.flashes.explode(1, x, y);
    if (big) { this.stars.setParticleTint(0xffe066); this.stars.explode(5, x, y); }
  }
  block(x: number, y: number) {
    this.sparks.setParticleTint(0x7ad0ff);
    this.sparks.explode(6, x, y);
    this.flashes.setParticleTint(0x7ad0ff);
    this.flashes.explode(1, x, y);
  }
  burst(x: number, y: number, color: number) {
    this.flames.explode(40, x, y + 60);
    this.sparks.setParticleTint(color);
    this.sparks.explode(30, x, y);
    const ring = this.scene.add.circle(x, y, 20, color, 0).setStrokeStyle(10, color, 0.9).setDepth(41).setBlendMode('ADD');
    this.scene.tweens.add({ targets: ring, radius: 170, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
  }
  glint(x: number, y: number, color: number) {
    const s = this.scene.add.image(x, y, 'star').setTint(color).setDepth(46).setScale(0.2).setBlendMode('ADD');
    this.scene.tweens.add({ targets: s, scale: 1.6, angle: 180, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
  }
  clash(x: number, y: number) { this.sparks.setParticleTint(0xffffff); this.sparks.explode(14, x, y); this.flashes.explode(1, x, y); }
  slam(x: number) {
    this.smoke.explode(8, x, FLOOR_Y);
    this.stars.setParticleTint(0xffc040);
    this.stars.explode(6, x, FLOOR_Y - 10);
  }
  rage(x: number, y: number) {
    this.flames.explode(30, x, y);
  }
  cash(x: number, y: number, n = 12) { this.bills.explode(n, x, y); }

  floatText(x: number, y: number, str: string, color = '#f2c76a', size = 34) {
    const t = text(this.scene, x, y, str, size, color, 700).setOrigin(0.5).setDepth(60).setStroke('#1a0806', 5);
    this.scene.tweens.add({ targets: t, y: y - 60, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  // ---------------------------------------------------------- projectiles
  drawProjectiles(projs: Projectile[], fighters: FighterState[], dt: number) {
    this.clock += dt / 16.67;
    const g = this.g;
    g.clear();
    for (const p of projs) {
      const dir = Math.sign(p.vx) || 1;
      const c = p.color;
      switch (p.shape) {
        case 'fireball': {
          const r = 22 + Math.sin(this.clock * 0.8) * 3;
          for (let i = 3; i >= 0; i--) { g.fillStyle([0xb3140f, 0xff5a1f, 0xffb02e, 0xfff3b0][3 - i], 0.85); g.fillCircle(p.x - dir * i * 7, p.y, r - i * 4 + (3 - i)); }
          g.fillStyle(0xff5a1f, 0.4); g.fillCircle(p.x - dir * 28, p.y, 12); g.fillCircle(p.x - dir * 42, p.y - 4, 7);
          break;
        }
        case 'hook': {
          const o = fighters[p.owner];
          const hx = o.x + o.facing * 40, hy = o.y - 150;
          g.lineStyle(3, 0x4a4a4a, 1);
          g.lineBetween(hx, hy, p.x, p.y);
          for (let i = 0; i < 1; i += 0.08) { g.fillStyle(0x9a9a9a, 1); g.fillCircle(hx + (p.x - hx) * i, hy + (p.y - hy) * i, 2.5); }
          g.lineStyle(5, 0xd8d8d8, 1);
          g.beginPath();
          g.arc(p.x, p.y + 4, 11, dir > 0 ? -Math.PI / 2 : Math.PI / 2, dir > 0 ? Math.PI * 0.75 : Math.PI * 0.25, dir < 0);
          g.strokePath();
          g.fillStyle(c, 1); g.fillTriangle(p.x + dir * 14, p.y, p.x, p.y - 8, p.x, p.y + 8);
          break;
        }
        case 'ice':
          g.fillStyle(0x66c8ff, 0.35); g.fillCircle(p.x, p.y, 30);
          g.fillStyle(0xcff4ff, 0.95);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + this.clock * 0.2;
            g.fillTriangle(p.x, p.y, p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22, p.x + Math.cos(a + 0.4) * 12, p.y + Math.sin(a + 0.4) * 12);
          }
          break;
        case 'hat': {
          const sx = Math.abs(Math.cos(this.clock * 0.6)) * 0.6 + 0.4;
          g.fillStyle(0x3a2a18, 1); g.fillEllipse(p.x, p.y + 2, 68 * sx, 16);
          g.fillStyle(0xd8c08a, 1); g.fillEllipse(p.x, p.y, 64 * sx, 13);
          g.fillStyle(0xc4a868, 1); g.fillTriangle(p.x - 18 * sx, p.y, p.x + 18 * sx, p.y, p.x, p.y - 16);
          g.lineStyle(2, 0xfff0c0, 0.6); g.strokeEllipse(p.x, p.y, 74 * sx, 20);
          break;
        }
        case 'laser':
          g.fillStyle(c, 0.35); g.fillRect(p.x - p.w / 2 - 20 * dir, p.y - 10, p.w + 20, 20);
          g.fillStyle(c, 1); g.fillRect(p.x - p.w / 2, p.y - 5, p.w, 10);
          g.fillStyle(0xffffff, 1); g.fillRect(p.x - p.w / 2, p.y - 2, p.w, 4);
          break;
        case 'acid':
          g.fillStyle(0x2e8a14, 1); g.fillCircle(p.x, p.y, 16);
          g.fillStyle(0x6cff3a, 1); g.fillCircle(p.x - 3, p.y - 3, 12);
          g.fillStyle(0xd8ffc0, 1); g.fillCircle(p.x - 6, p.y - 6, 4);
          g.fillStyle(0x6cff3a, 0.7); g.fillCircle(p.x - dir * 16, p.y + 6, 5);
          break;
        case 'lightning':
        case 'beam': {
          const len = p.shape === 'beam' ? 70 : 80;
          for (const [w, col, a] of [[12, c, 0.35], [5, c, 1], [2, 0xffffff, 1]] as const) {
            g.lineStyle(w, col, a);
            g.beginPath();
            g.moveTo(p.x - dir * len / 2, p.y);
            for (let i = 1; i <= 6; i++) g.lineTo(p.x - dir * len / 2 + dir * (len / 6) * i, p.y + (Math.random() - 0.5) * (p.shape === 'beam' ? 10 : 30));
            g.strokePath();
          }
          if (p.shape === 'lightning') { g.fillStyle(c, 0.3); g.fillCircle(p.x, p.y, 26); }
          break;
        }
        case 'cash': {
          g.fillStyle(0x5cff7a, 0.3); g.fillEllipse(p.x, p.y, 58, 34);
          const t = this.clock * 0.3 + p.id;
          const w = 40, h = 20 * (0.6 + 0.4 * Math.abs(Math.cos(t)));
          g.fillStyle(0x2f6b3a, 1); g.fillRect(p.x - w / 2, p.y - h / 2, w, h);
          g.lineStyle(2, 0xbff5c4, 1); g.strokeRect(p.x - w / 2 + 3, p.y - h / 2 + 2, w - 6, h - 4);
          g.fillStyle(0xbff5c4, 1); g.fillEllipse(p.x, p.y, 9, h * 0.6);
          break;
        }
        case 'shockwave':
          g.fillStyle(c, 0.5);
          for (let i = 0; i < 4; i++) {
            const x = p.x - dir * i * 16;
            const h = 40 - i * 8 + Math.sin(this.clock + i) * 4;
            g.fillTriangle(x - 10, FLOOR_Y, x + 10, FLOOR_Y, x, FLOOR_Y - h);
          }
          g.fillStyle(0xfff0b0, 0.8); g.fillTriangle(p.x - 6, FLOOR_Y, p.x + 6, FLOOR_Y, p.x, FLOOR_Y - 46);
          break;
      }
    }
  }

  // ---------------------------------------------------------- Moetalities
  /** Plays a finisher. Total length ~4.6 s; the sim announces "MOETALITY" near the end. */
  moetality(kind: MoetalityKind, W: FighterView, L: FighterView, wf: FighterState, lf: FighterState, color: number) {
    const s = this.scene;
    const delay = (ms: number, fn: () => void) => s.time.delayedCall(ms, fn);
    const cam = s.cameras.main;
    const lx = () => lf.x, ly = FLOOR_Y - 100;
    const flash = (c = 0xffffff, ms = 120) => cam.flash(ms, (c >> 16) & 255, (c >> 8) & 255, c & 255);
    s.tweens.add({ targets: cam, zoom: 1.12, duration: 600, ease: 'Sine.easeInOut' });
    cam.pan((wf.x + lf.x) / 2, 420, 600, 'Sine.easeInOut');
    const done = () => { s.tweens.add({ targets: cam, zoom: 1, duration: 500 }); cam.pan(640, 360, 500); };
    delay(4300, done);

    switch (kind) {
      case 'moon': {
        delay(400, () => { W.forcePose = { a2: [3.05, 0.05], a1: [0.4, 1.6], lean: 0.05 }; audio.play('hitBig'); this.hit(lx(), FLOOR_Y - 150, true); cam.shake(200, 0.01); });
        delay(450, () => {
          L.forcePose = { rot: -0.6 };
          s.tweens.add({ targets: L.fx, oy: -900, ox: 1030 - lf.x, sx: 0.15, sy: 0.15, rot: Math.PI * 6, duration: 1300, ease: 'Cubic.easeIn' });
        });
        delay(1750, () => {
          L.fx.hidden = true;
          audio.play('pop');
          this.stars.setParticleTint(0xffffff);
          this.stars.explode(14, 1030, 120);
          const ding = text(s, 1030, 60, 'DING!', 44, '#fff4cf', 700).setOrigin(0.5).setDepth(61).setStroke('#1a0806', 6).setScrollFactor(0);
          s.tweens.add({ targets: ding, y: 30, alpha: 0, delay: 600, duration: 800, onComplete: () => ding.destroy() });
          const dent = s.add.circle(1050, 110, 12, 0x8a8aa0, 0.9).setDepth(2);
          delay(3000, () => dent.destroy());
        });
        delay(2200, () => { W.forcePose = null; });
        break;
      }
      case 'shatter': {
        delay(300, () => { audio.play('ice'); L.fx.tint = 0x9fe0ff; s.tweens.add({ targets: L.fx, tintAmt: 0.7, duration: 600 }); });
        const block = s.add.rectangle(lx(), FLOOR_Y - 100, 110, 220, 0xbff0ff, 0).setStrokeStyle(4, 0xe8fbff, 0).setDepth(32);
        s.tweens.add({ targets: block, fillAlpha: 0.35, strokeAlpha: 0.9, duration: 700, delay: 300 });
        delay(1700, () => {
          W.forcePose = { a2: [1.57, 0], lean: 0.25 };
          audio.play('shatter'); audio.play('boom', 0.6);
          block.destroy();
          L.fx.hidden = true;
          this.shards.explode(50, lx(), FLOOR_Y - 100);
          cam.shake(300, 0.015);
          flash(0xbff0ff);
          for (let i = 0; i < 8; i++) {
            const h = s.add.image(lx(), FLOOR_Y - 140, headKey(lf.fid)).setDisplaySize(26, 28).setDepth(46);
            s.tweens.add({ targets: h, x: lx() + Phaser.Math.Between(-320, 320), y: FLOOR_Y - 10, angle: Phaser.Math.Between(-720, 720), duration: 900 + i * 60, ease: 'Bounce.easeOut' });
            delay(3800, () => h.destroy());
          }
        });
        delay(2300, () => { W.forcePose = null; });
        break;
      }
      case 'burn': {
        const ev = s.time.addEvent({ delay: 60, repeat: 26, callback: () => this.flames.explode(6, lx() + Phaser.Math.Between(-40, 40), FLOOR_Y - Phaser.Math.Between(0, 180)) });
        delay(200, () => { audio.play('fire'); W.forcePose = { a1: [-1.6, 0.1], a2: [1.6, 0.1] }; L.fx.tint = 0x1a0a06; s.tweens.add({ targets: L.fx, tintAmt: 0.92, duration: 1500 }); });
        delay(900, () => audio.play('fire'));
        delay(2000, () => {
          ev.remove();
          audio.play('pop');
          s.tweens.add({ targets: L.fx, sy: 0.08, sx: 1.4, duration: 400, ease: 'Cubic.easeIn' });
          this.smoke.explode(16, lx(), FLOOR_Y - 20);
          W.forcePose = null;
        });
        break;
      }
      case 'squash': {
        const startX = wf.x;
        delay(200, () => { audio.play('jump'); W.forcePose = { a1: [3.0, 0.2], a2: [3.0, 0.2], f1: [-16, -34], f2: [22, -46] }; });
        s.tweens.add({ targets: W.fx, ox: lf.x - startX, duration: 900, delay: 200, ease: 'Sine.easeInOut' });
        s.tweens.add({ targets: W.fx, oy: -420, duration: 450, delay: 200, ease: 'Cubic.easeOut', yoyo: true, hold: 0 });
        delay(1100, () => {
          audio.play('slam'); audio.play('boom', 0.6);
          cam.shake(400, 0.025);
          L.fx.sy = 0.12; L.fx.sx = 2.0;
          W.forcePose = { hipY: 56 };
          this.slam(lf.x);
          this.stars.setParticleTint(0xffe066);
          this.stars.explode(10, lf.x, FLOOR_Y - 20);
        });
        delay(1700, () => {
          W.forcePose = null;
          s.tweens.add({ targets: W.fx, ox: 0, duration: 600, ease: 'Sine.easeInOut' });
        });
        break;
      }
      case 'zap': {
        const bolt = s.add.graphics().setDepth(42).setBlendMode('ADD');
        let n = 0;
        const ev = s.time.addEvent({
          delay: 110, repeat: 14, callback: () => {
            n++;
            bolt.clear();
            for (const [w, a] of [[14, 0.3], [5, 1], [2, 1]] as const) {
              bolt.lineStyle(w, w === 2 ? 0xffffff : color, a);
              bolt.beginPath();
              let x = lx() + Phaser.Math.Between(-60, 60);
              bolt.moveTo(x, -20);
              for (let y = 0; y <= FLOOR_Y - 120; y += 40) { x += Phaser.Math.Between(-30, 30); bolt.lineTo(x, y); }
              bolt.lineTo(lx(), FLOOR_Y - 120);
              bolt.strokePath();
            }
            L.fx.tint = n % 2 ? 0xffffff : 0x000000; L.fx.tintAmt = n % 2 ? 0.8 : 0.9;
            this.sparks.setParticleTint(color);
            this.sparks.explode(10, lx(), FLOOR_Y - 120);
            if (n % 3 === 0) audio.play('zap');
            cam.shake(80, 0.006);
          },
        });
        delay(200, () => { W.forcePose = { a2: [3.0, 0.1], a1: [3.0, 0.1] }; });
        delay(1900, () => {
          ev.remove(); bolt.destroy();
          L.fx.hidden = true;
          audio.play('boom');
          flash(color, 200);
          const pile = s.add.ellipse(lx(), FLOOR_Y - 6, 70, 22, 0x1a1414).setDepth(31);
          this.smoke.explode(18, lx(), FLOOR_Y - 10);
          delay(2600, () => pile.destroy());
          W.forcePose = null;
        });
        break;
      }
      case 'melt': {
        delay(200, () => { audio.play('fire', 0.5); L.fx.tint = 0x6cff3a; s.tweens.add({ targets: L.fx, tintAmt: 0.6, duration: 600 }); });
        const puddle = s.add.ellipse(lx(), FLOOR_Y + 2, 10, 6, 0x4ccf2a, 0.9).setDepth(31);
        s.tweens.add({ targets: L.fx, sy: 0.02, sx: 1.8, duration: 1800, delay: 500, ease: 'Sine.easeIn' });
        s.tweens.add({ targets: puddle, width: 220, height: 30, duration: 1800, delay: 500 });
        const ev = s.time.addEvent({ delay: 150, repeat: 14, callback: () => { const b = s.add.circle(lx() + Phaser.Math.Between(-60, 60), FLOOR_Y - 4, Phaser.Math.Between(3, 7), 0x9cff7a).setDepth(32); s.tweens.add({ targets: b, y: b.y - 30, alpha: 0, duration: 600, onComplete: () => b.destroy() }); } });
        delay(2600, () => { ev.remove(); L.fx.hidden = true; audio.play('pop', 0.5); });
        delay(4600, () => puddle.destroy());
        break;
      }
      case 'tiny': {
        delay(300, () => { W.forcePose = { a2: [1.6, 0], lean: 0.06 }; audio.play('teleport'); });
        s.tweens.add({ targets: L.fx, sx: 0.22, sy: 0.22, duration: 900, delay: 400, ease: 'Back.easeIn' });
        delay(1500, () => {
          audio.play('ouch');
          const away = lf.x > wf.x ? 1 : -1;
          L.forcePose = { lean: 0.4 };
          s.tweens.add({ targets: L.fx, ox: away * 900, duration: 1600, ease: 'Sine.easeIn' });
          const sq = text(s, lx(), FLOOR_Y - 70, 'eep!', 30, '#ffffff', 700).setOrigin(0.5).setDepth(60);
          s.tweens.add({ targets: sq, y: sq.y - 40, alpha: 0, duration: 900, onComplete: () => sq.destroy() });
        });
        delay(2200, () => { W.forcePose = { a1: [0.6, 1.4], a2: [0.6, 1.4], lean: -0.25 }; audio.play('taunt'); });
        delay(3400, () => { W.forcePose = null; });
        break;
      }
      case 'explode': {
        delay(200, () => { W.forcePose = { a2: [1.6, 0], lean: 0.1 }; });
        const wob = s.tweens.add({ targets: L.fx, sx: 1.7, sy: 1.5, duration: 1500, delay: 300, ease: 'Sine.easeIn' });
        const ev = s.time.addEvent({ delay: 90, repeat: 18, callback: () => { L.fx.ox = Phaser.Math.Between(-5, 5); L.fx.tint = color; L.fx.tintAmt = Math.min(0.7, L.fx.tintAmt + 0.04); } });
        delay(1900, () => {
          wob.stop(); ev.remove();
          L.fx.hidden = true;
          audio.play('boom'); audio.play('pop');
          this.confetti.explode(90, lx(), FLOOR_Y - 120);
          this.sparks.setParticleTint(color);
          this.sparks.explode(30, lx(), FLOOR_Y - 120);
          cam.shake(400, 0.02);
          flash(color, 160);
          W.forcePose = null;
        });
        break;
      }
      case 'split': {
        const hat = s.add.ellipse(wf.x, FLOOR_Y - 200, 70, 16, 0xd8c08a).setDepth(45).setStrokeStyle(2, 0x3a2a18);
        delay(200, () => { W.forcePose = { a2: [1.57, 0], lean: 0.22 }; audio.play('whooshBig'); });
        s.tweens.add({ targets: hat, x: lx() + (lf.x > wf.x ? 400 : -400), y: FLOOR_Y - 110, duration: 700, delay: 250, ease: 'Linear', onComplete: () => hat.destroy() });
        delay(600, () => { audio.play('hitBig'); this.hit(lx(), FLOOR_Y - 110, true); flash(0xffffff, 80); });
        delay(1400, () => {
          // Fake the split: clone the loser and mask top / bottom halves.
          const cut = FLOOR_Y - 105;
          const top = new FighterView(s, lf.fid, L.scale);
          top.setDepth(L.root.depth + 1);
          top.pose = { ...L.pose };
          const mTop = s.make.graphics({}, false); mTop.fillRect(0, 0, 1280, cut);
          const mBot = s.make.graphics({}, false); mBot.fillRect(0, cut, 1280, 720 - cut);
          top.root.setMask(mTop.createGeometryMask());
          L.root.setMask(mBot.createGeometryMask());
          top.shadow.setVisible(false);
          const state = { ...lf, state: 'dizzy' as const };
          const loop = s.time.addEvent({ delay: 16, loop: true, callback: () => top.update(state, lf.x, lf.y, FLOOR_Y, 16) });
          s.tweens.add({ targets: top.fx, ox: (lf.x > wf.x ? 1 : -1) * 70, oy: 95, rot: -1.2, duration: 900, ease: 'Bounce.easeOut' });
          audio.play('slam', 0.6);
          delay(3000, () => { loop.remove(); top.destroy(); mTop.destroy(); mBot.destroy(); L.root.clearMask(); });
        });
        delay(1800, () => { W.forcePose = null; });
        break;
      }
      case 'credits': {
        const barT = s.add.rectangle(640, -40, 1280, 80, 0x000000).setDepth(70).setScrollFactor(0);
        const barB = s.add.rectangle(640, 760, 1280, 80, 0x000000).setDepth(70).setScrollFactor(0);
        s.tweens.add({ targets: barT, y: 40, duration: 500 });
        s.tweens.add({ targets: barB, y: 680, duration: 500 });
        const ev = s.time.addEvent({ delay: 180, repeat: 7, callback: () => { flash(0xffffff, 60); audio.play('select', 0.6); } });
        delay(300, () => { W.forcePose = { a2: [2.25, 2.65], a1: [0.2, 0.4] }; });
        delay(1700, () => {
          ev.remove();
          audio.play('boom');
          this.flames.explode(60, lx(), FLOOR_Y - 60);
          this.confetti.explode(40, lx(), FLOOR_Y - 100);
          cam.shake(400, 0.02);
          L.fx.hidden = true;
          W.forcePose = { a1: [0.4, 0.6], a2: [0.5, 0.6], lean: -0.05 };
        });
        delay(2200, () => {
          const lines = [
            'THE END', '',
            `STARRING  ${ROSTER[wf.fid].name.toUpperCase()}`,
            `ALSO STARRING  ${ROSTER[lf.fid].name.toUpperCase()}  as "Guy Who Lost"`,
            'NO MOES WERE HARMED*', '*several were', 'MOERTAL KOMBAT PICTURES',
          ];
          const roll = text(s, 640, 760, lines.join('\n'), 30, '#f4ead8', 600).setOrigin(0.5, 0).setAlign('center').setDepth(71).setScrollFactor(0);
          s.tweens.add({ targets: roll, y: 120, duration: 2400, ease: 'Linear' });
          delay(2500, () => { roll.destroy(); barT.destroy(); barB.destroy(); W.forcePose = null; });
        });
        break;
      }
      case 'cash': {
        // Zein opens a briefcase of glowing cash. The money does the rest.
        const dir = lf.x > wf.x ? 1 : -1;
        const bx = wf.x + dir * 50, by = FLOOR_Y - 110;
        const caseG = s.add.container(bx, by).setDepth(36);
        const body = s.add.rectangle(0, 0, 70, 46, 0x3a2414).setStrokeStyle(3, 0xd8b040);
        const handle = s.add.rectangle(0, -28, 22, 8, 0x000000, 0).setStrokeStyle(3, 0xd8b040);
        const glow = s.add.ellipse(0, -18, 10, 10, 0x5cff7a, 0.0).setBlendMode('ADD');
        const lid = s.add.rectangle(0, -23, 70, 10, 0x4a3020).setStrokeStyle(3, 0xd8b040).setOrigin(0.5, 1);
        caseG.add([glow, body, handle, lid]);
        caseG.setScale(0);
        delay(150, () => { W.forcePose = { a2: [1.3, 0.3], a1: [0.3, 0.6], lean: 0.05 }; });
        s.tweens.add({ targets: caseG, scale: 1, duration: 300, delay: 200, ease: 'Back.easeOut' });
        delay(900, () => {
          audio.play('cash');
          s.tweens.add({ targets: lid, angle: dir > 0 ? -110 : 110, y: -23, duration: 250, ease: 'Back.easeOut' });
          s.tweens.add({ targets: glow, width: 160, height: 120, fillAlpha: 0.55, duration: 300 });
          flash(0x5cff7a, 150);
        });
        const stream = s.time.addEvent({ delay: 50, repeat: 30, startAt: 0, paused: true, callback: () => {
          this.bills.explode(3, bx + dir * 20, by - 20);
          if (Math.random() < 0.3) audio.play('cash', 0.4);
        } });
        delay(1150, () => {
          stream.paused = false;
          const beam = s.add.rectangle((bx + lf.x) / 2, by - 10, Math.abs(lf.x - bx), 40, 0x5cff7a, 0.35).setDepth(35).setBlendMode('ADD');
          s.tweens.add({ targets: beam, alpha: 0, duration: 1300, onComplete: () => beam.destroy() });
          L.fx.tint = 0x5cff7a; L.fx.tintAmt = 0.4;
          L.forcePose = { rot: -0.5 };
        });
        delay(2000, () => {
          audio.play('boom');
          cam.shake(400, 0.02);
          flash(0x5cff7a, 220);
          s.tweens.add({ targets: L.fx, ox: dir * 900, oy: -500, rot: Math.PI * 5, sx: 0.4, sy: 0.4, duration: 1100, ease: 'Cubic.easeIn', onComplete: () => { L.fx.hidden = true; } });
          for (let i = 0; i < 6; i++) delay(i * 120, () => this.bills.explode(10, Phaser.Math.Between(100, 1180), -20));
        });
        delay(2600, () => { W.forcePose = { a2: [2.25, 2.65], a1: [0.2, 0.4] }; this.glint(W.headTop.x * (wf.facing) + wf.x, FLOOR_Y - 215, 0x5cff7a); audio.play('taunt'); });
        delay(3500, () => { W.forcePose = null; s.tweens.add({ targets: caseG, scale: 0, duration: 300, onComplete: () => caseG.destroy() }); });
        break;
      }
    }
  }
}

/** Darker shade helper re-export for HUD use. */
export { shade };
