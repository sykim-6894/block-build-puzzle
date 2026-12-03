import * as Phaser from 'phaser';

export const W = 720;
export const H = 1280;
// Draw at the screen's real pixel density so text stays sharp on phones.
export const RES = Math.min(3, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
export const FONT = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

export const C = {
  bg: 0x12101c,
  panel: 0x221d33,
  panel2: 0x2d2645,
  line: 0x4a4068,
  text: '#f4eee0',
  dim: '#9a90b8',
  chips: 0x3d8bff,
  mult: 0xff4d5e,
  gold: '#ffd25a',
  goldN: 0xffd25a,
};

// Piece colours (index = Piece.color)
export const BLOCK = [0xff6b6b, 0xffb347, 0x6bd968, 0x4fb3ff, 0xc07bff];
export const STONE = 0x6e6878;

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
    g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 14);
    g.fillStyle(color, 1).fillRoundedRect(-w / 2, -h / 2 + (down ? 4 : 0), w, h, 14);
    g.fillStyle(0xffffff, 0.18).fillRoundedRect(-w / 2 + 4, -h / 2 + 4 + (down ? 4 : 0), w - 8, h / 2 - 4, 10);
  };
  draw(false);
  const t = text(scene, 0, 0, label, size).setOrigin(0.5);
  c.add([g, t]);
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  c.add(zone);
  zone.on('pointerdown', () => {
    draw(true);
    t.y = 4;
  });
  zone.on('pointerout', () => {
    draw(false);
    t.y = 0;
  });
  zone.on('pointerup', () => {
    draw(false);
    t.y = 0;
    onClick();
  });
  return Object.assign(c, { label: t, setColor: (col: number) => { color = col; draw(false); } });
}
