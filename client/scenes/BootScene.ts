import Phaser from 'phaser';
import { buildPortraits, buildHeads, buildBackground, buildWordmarks, buildFxTextures } from '../render/art';
import { input } from '../input';
import { createMuteButton } from '../ui/overlay';
import { setLoad } from '../main';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.load.image('select', '/assets/character_select.png');
    this.load.image('honorary', '/assets/honorary_moe.png');
    this.load.svg('emblem', '/assets/brand/moertal-emblem.svg', { width: 400, height: 440 });
    this.load.image('emblem256', '/assets/brand/moertal-emblem-256.png');
    this.load.image('emblem512', '/assets/brand/moertal-emblem-512.png');
    this.load.on('progress', (p: number) => setLoad(0.66 + p * 0.3));
  }

  create() {
    buildPortraits(this);
    buildHeads(this);
    buildFxTextures(this);
    buildBackground(this);
    buildWordmarks(this);
    input.attachCanvas(this.game.canvas);
    createMuteButton();
    setLoad(1, 'FIGHT!');
    const loading = document.getElementById('loading');
    loading?.classList.add('done');
    setTimeout(() => loading?.remove(), 600);
    const room = new URLSearchParams(location.search).get('room');
    this.scene.start('Select', room ? { mode: 'joinLink', room } : { mode: 'title' });
  }
}
