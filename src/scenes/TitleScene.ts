import * as Phaser from 'phaser';
import { newRun } from '../core/game';
import { loadBest, loadRun } from '../save';
import { BLOCK, C, H, W, box, button, fitCamera, fmt, text } from '../ui';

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
        g.fillStyle(C.ink, 0.12).fillRect(b.x + 5, b.y + 5, b.s, b.s);
        g.fillStyle(b.c, 0.3).fillRect(b.x, b.y, b.s, b.s);
      }
    });

    const plate = this.add.graphics();
    box(plate, -(W - 180) / 2, -75, W - 180, 150, 0xd9533c, { sh: 10, line: 5 });
    plate.setPosition(W / 2, 296).setAngle(-3);
    const title = text(this, W / 2, 296, '블록 붐', 104, '#faf3e3').setOrigin(0.5).setStroke('#2a1f17', 14).setShadow(7, 7, '#2a1f17', 0, true, true).setAngle(-3);
    this.tweens.add({ targets: [title, plate], angle: -1, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.inOut' });
    text(this, W / 2, 440, '줄을 지우고, 폭탄을 터뜨리고,\n부적을 모아 점수를 폭발시켜라', 28, C.text, false).setOrigin(0.5).setLineSpacing(10);

    const best = loadBest();
    if (best.total > 0)
      text(this, W / 2, 530, `최고 기록  ${fmt(best.total)}점 · 라운드 ${best.round} · 한 번에 ${fmt(best.move)}`, 22, C.gold).setOrigin(0.5);

    const saved = loadRun();
    let y = 700;
    if (saved) {
      button(this, W / 2, y, 440, 110, `이어하기 (라운드 ${saved.round})`, () => this.scene.start('Game', { run: saved }), C.green, 36);
      y += 150;
    }
    button(this, W / 2, y, 440, 110, '새로 시작', () => this.scene.start('Game', { run: newRun() }), C.mult, 40);

    text(this, W / 2, H - 120, '조각을 끌어서 8×8 판에 놓기 · 가로/세로 줄이 차면 지워져요', 20, C.dim).setOrigin(0.5);
  }
}
