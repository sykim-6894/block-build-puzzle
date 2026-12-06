import * as Phaser from 'phaser';

export const W = 720;
export const H = 1280;
// Draw at the screen's real pixel density so text stays sharp on phones.
export const RES = Math.min(3, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
export const FONT = 'Galmuri11, sans-serif';

// Paper-and-ink look: cream card stock, flat printed colours, hard black outlines.
export const C = {
  bg: 0xefe4cc,
  panel: 0xe2d2ad,
  panel2: 0xd5c296,
  line: 0x2a1f17,
  ink: 0x2a1f17,
  paper: 0xfaf3e3,
  text: '#2a1f17',
  dim: '#7a6650',
  chips: 0x2f6fa8,
  mult: 0xc8442f,
  gold: '#a8620a',
  goldN: 0xe8a33a,
  green: 0x4f8f3e,
  grey: 0x9c907c,
  boss: '#b23a24',
};

// Piece colours (index = Piece.color)
export const BLOCK = [0xd9533c, 0xeea23a, 0x5f9e4a, 0x3d79b4, 0x8b5ca6];
export const STONE = 0x8c8478;

/** Flat card: hard ink shadow offset down-right, flat fill, ink outline. */
export function box(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, o: { r?: number; sh?: number; line?: number; alpha?: number } = {}) {
  const r = o.r ?? 6;
  const sh = o.sh ?? 5;
  const a = o.alpha ?? 1;
  if (sh) g.fillStyle(C.ink, a).fillRoundedRect(x + sh, y + sh, w, h, r);
  g.fillStyle(fill, a).fillRoundedRect(x, y, w, h, r);
  if (o.line !== 0) g.lineStyle(o.line ?? 3, C.ink, a).strokeRoundedRect(x, y, w, h, r);
}

export function fitCamera(scene: Phaser.Scene) {
  const cam = scene.cameras.main;
  cam.setZoom(RES);
  cam.centerOn(W / 2, H / 2);
}

export function text(scene: Phaser.Scene, x: number, y: number, s: string, size = 28, color = C.text, bold = true) {
  return scene.add
    .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center' })
    .setResolution(RES);
}

export function fmt(n: number): string {
  if (n >= 1e12) return n.toExponential(2).replace('+', '');
  return Math.round(n).toLocaleString('en-US');
}

export function fmtMult(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  color = 0x3d8bff,
  size = 30,
) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (down: boolean) => {
    g.clear();
    g.fillStyle(C.ink, 1).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w, h, 8);
    const d = down ? 5 : 0;
    g.fillStyle(color, 1).fillRoundedRect(-w / 2 + d, -h / 2 + d, w, h, 8);
    g.lineStyle(4, C.ink, 1).strokeRoundedRect(-w / 2 + d, -h / 2 + d, w, h, 8);
  };
  draw(false);
  const t = text(scene, 0, 0, label, size, '#faf3e3').setOrigin(0.5).setStroke('#2a1f17', 6);
  c.add([g, t]);
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  c.add(zone);
  zone.on('pointerdown', () => {
    draw(true);
    t.x = 5;
    t.y = 5;
  });
  zone.on('pointerout', () => {
    draw(false);
    t.x = 0;
    t.y = 0;
  });
  zone.on('pointerup', () => {
    draw(false);
    t.x = 0;
    t.y = 0;
    onClick();
  });
  return Object.assign(c, { label: t, setColor: (col: number) => { color = col; draw(false); } });
}
