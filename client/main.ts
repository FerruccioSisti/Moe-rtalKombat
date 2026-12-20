import '@fontsource/teko/500.css';
import '@fontsource/teko/600.css';
import '@fontsource/teko/700.css';
import './ui/styles.css';
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { SelectScene } from './scenes/SelectScene';
import { FightScene } from './scenes/FightScene';
import { OptionsScene } from './scenes/OptionsScene';
import { ExtrasScene } from './scenes/ExtrasScene';
import { audio } from './audio';
import { account } from './net';
import { STAGE_W, STAGE_H } from '../shared/constants';

const fill = document.getElementById('load-fill') as HTMLDivElement;
const tip = document.getElementById('load-tip') as HTMLDivElement;
export const setLoad = (p: number, msg?: string) => {
  fill.style.width = `${Math.round(p * 100)}%`;
  if (msg) tip.textContent = msg;
};

async function start() {
  setLoad(0.02, 'Sharpening Moes...');
  try {
    await Promise.all([document.fonts.load('700 40px Teko'), document.fonts.load('600 40px Teko'), document.fonts.load('500 20px Teko')]);
  } catch { /* fall back to system font */ }
  setLoad(0.05, 'Loading sounds...');
  await Promise.all([
    audio.preload((p) => setLoad(0.05 + p * 0.6)),
    account.restore(),
  ]);
  setLoad(0.66, 'Polishing the money suit...');
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: STAGE_W,
    height: STAGE_H,
    backgroundColor: '#070506',
    dom: { createContainer: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, roundPixels: false },
    scene: [BootScene, SelectScene, FightScene, OptionsScene, ExtrasScene],
  });
  (window as unknown as { game: Phaser.Game }).game = game;
}

void start();
