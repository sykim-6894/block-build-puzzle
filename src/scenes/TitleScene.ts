import * as Phaser from 'phaser';
import { newRun } from '../core/game';
import { loadBest, loadRun } from '../save';
import { BLOCK, C, H, W, button, fitCamera, fmt, text } from '../ui';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    fitCamera(this);
    // falling blocks in the background
    const g = this.add.graphics();
    const blocks = Array.from({ length: 26 }, () => ({
      x: Phaser.Math.Between(0, W),
      y: Phaser.Math.Between(-H, H),
      s: Phaser.Math.Between(30, 70),
      v: Phaser.Math.FloatBetween(0.6, 2),
      c: Phaser.Utils.Array.GetRandom(BLOCK) as number,
    }));
    this.events.on('update', () => {
      g.clear();
      for (const b of blocks) {
        b.y += b.v;
        if (b.y > H + 80) b.y = -80;
        g.fillStyle(b.c, 0.18).fillRoundedRect(b.x, b.y, b.s, b.s, 8);
      }
    });

    const title = text(this, W / 2, 300, '블록 붐', 110, '#ffd25a').setOrigin(0.5).setStroke('#3a1f00', 12);
    this.tweens.add({ targets: title, scale: 1.06, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    text(this, W / 2, 400, '줄을 지우고, 폭탄을 터뜨리고,\n부적을 모아 점수를 폭발시켜라', 28, C.dim).setOrigin(0.5).setLineSpacing(10);

    const best = loadBest();
    if (best.total > 0)
      text(this, W / 2, 500, `최고 기록  ${fmt(best.total)}점 · 라운드 ${best.round} · 한 번에 ${fmt(best.move)}`, 22, C.gold).setOrigin(0.5);

    const saved = loadRun();
    let y = 700;
    if (saved) {
      button(this, W / 2, y, 440, 110, `이어하기 (라운드 ${saved.round})`, () => this.scene.start('Game', { run: saved }), 0x2fbf71, 36);
      y += 150;
    }
    button(this, W / 2, y, 440, 110, '새로 시작', () => this.scene.start('Game', { run: newRun() }), 0x3d8bff, 40);

    text(this, W / 2, H - 120, '조각을 끌어서 8×8 판에 놓기 · 가로/세로 줄이 차면 지워져요', 20, C.dim).setOrigin(0.5);
  }
}
