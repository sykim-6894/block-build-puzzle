import * as Phaser from 'phaser';
import './style.css';
import { GameScene } from './scenes/GameScene';
import { TitleScene } from './scenes/TitleScene';
import { unlockAudio } from './sfx';
import { C, H, RES, W } from './ui';

async function start() {
  await Promise.all([document.fonts.load('12px Galmuri11'), document.fonts.load('bold 12px Galmuri11')]).catch(() => undefined);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W * RES,
    height: H * RES,
    backgroundColor: C.bg,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [TitleScene, GameScene],
  });
  const unlock = () => unlockAudio();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  (window as unknown as { boom: unknown }).boom = { game };
}

void start();
