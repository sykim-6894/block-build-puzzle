import * as Phaser from 'phaser';
import { CHARMS, MAX_CHARMS, type CharmId } from '../core/charms';
import {
  BOSSES,
  N,
  ROUNDS,
  SETS_PER_ROUND,
  buy,
  canPlace,
  idx,
  isBossRound,
  newRun,
  nextRound,
  place,
  reroll,
  sell,
  sellPrice,
  targetFor,
  type Cell,
  type MoveResult,
  type RunState,
} from '../core/game';
import { shapeSize, type Piece } from '../core/pieces';
import { recordBest, saveRun } from '../save';
import { sfx } from '../sfx';
import { BLOCK, C, H, STONE, W, box, button, fitCamera, fmt, fmtMult, text } from '../ui';

const CELL = 78;
const BX = (W - CELL * N) / 2;
const BY = 384;
const HAND_Y = 1135;
const HAND_X = [125, 360, 595];
const MINI = 42;
const DRAG_LIFT = 150; // the dragged piece floats above the finger

type Txt = Phaser.GameObjects.Text;

export class GameScene extends Phaser.Scene {
  st!: RunState;
  boardG!: Phaser.GameObjects.Graphics;
  ghostG!: Phaser.GameObjects.Graphics;
  handG!: Phaser.GameObjects.Graphics;
  dragG!: Phaser.GameObjects.Graphics;
  bombTexts: Txt[] = [];
  hud: Record<string, Txt> = {};
  barG!: Phaser.GameObjects.Graphics;
  calcG!: Phaser.GameObjects.Graphics;
  charmLayer!: Phaser.GameObjects.Container;
  overlay?: Phaser.GameObjects.Container;
  tip?: Phaser.GameObjects.Container;
  particles!: Phaser.GameObjects.Particles.ParticleEmitter;
  drag: { slot: number; c: number; r: number; ok: boolean } | null = null;
  busy = false;
  shownScore = 0;
  sellArm: CharmId | null = null;
  setsG!: Phaser.GameObjects.Graphics;
  setsLabel!: Txt;
  setsPulse?: Phaser.Tweens.Tween;
  pops: (Txt | undefined)[] = [];

  constructor() {
    super('Game');
  }

  init(data: { run: RunState }) {
    this.st = data.run;
    this.drag = null;
    this.busy = false;
    this.overlay = undefined;
    this.tip = undefined;
    this.bombTexts = [];
    this.hud = {};
    this.shownScore = this.st.score;
  }

  create() {
    fitCamera(this);
    (window as unknown as { __scene: unknown }).__scene = this;
    if (!this.textures.exists('px')) {
      const g = this.make.graphics({}, false);
      g.fillStyle(0xffffff).fillRect(0, 0, 10, 10);
      g.generateTexture('px', 10, 10);
      g.destroy();
    }
    this.buildHud();
    this.boardG = this.add.graphics();
    this.ghostG = this.add.graphics();
    for (let i = 0; i < N * N; i++) {
      const t = text(this, BX + (i % N) * CELL + CELL / 2, BY + Math.floor(i / N) * CELL + CELL / 2 + 2, '', 30)
        .setOrigin(0.5)
        .setStroke('#2a1f17', 7)
        .setVisible(false);
      this.bombTexts.push(t);
    }
    this.handG = this.add.graphics();
    this.dragG = this.add.graphics().setDepth(20);
    this.particles = this.add.particles(0, 0, 'px', {
      speed: { min: 120, max: 520 },
      lifespan: { min: 350, max: 800 },
      scale: { start: 1.1, end: 0 },
      gravityY: 900,
      emitting: false,
    });
    this.particles.setDepth(30);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));

    this.refresh();
    if (this.st.phase === 'shop') this.showShop();
    else if (this.st.phase === 'over') this.showGameOver();
    else this.roundIntro();
  }

  // ───────────────────────── HUD ─────────────────────────

  buildHud() {
    const menu = text(this, 28, 30, '≡', 44).setInteractive({ useHandCursor: true });
    menu.on('pointerup', () => {
      saveRun(this.st);
      this.scene.start('Title');
    });
    this.hud.round = text(this, 80, 36, '', 30);
    this.hud.coins = text(this, W - 28, 36, '', 30, C.gold).setOrigin(1, 0);
    this.hud.score = text(this, W / 2, 112, '', 56).setOrigin(0.5);
    this.barG = this.add.graphics();
    this.hud.target = text(this, 30, 152, '', 22, C.dim);
    this.calcG = this.add.graphics();
    this.hud.chips = text(this, 190, 240, '0', 50, '#faf3e3').setStroke('#2a1f17', 8).setOrigin(0.5);
    this.hud.x = text(this, W / 2, 232, '×', 44, C.text).setOrigin(0.5);
    this.hud.mult = text(this, 526, 240, '0', 50, '#faf3e3').setStroke('#2a1f17', 8).setOrigin(0.5);
    this.hud.chipsL = text(this, 195, 204, '칩', 17, '#faf3e3').setOrigin(0.5);
    this.hud.multL = text(this, 525, 204, '배수', 17, '#faf3e3').setOrigin(0.5);
    this.charmLayer = this.add.container(0, 0);
    this.drawCalc();
  }

  drawCalc() {
    const g = this.calcG;
    g.clear();
    box(g, 50, 188, 280, 86, C.chips);
    box(g, 386, 188, 280, 86, C.mult);
  }

  refreshHud() {
    const st = this.st;
    const boss = st.boss ? `  ☠ ${BOSSES[st.boss].name}` : '';
    this.hud.round.setText(`라운드 ${st.round}/${ROUNDS}${boss}`).setColor(st.boss ? C.boss : C.text);
    this.hud.coins.setText(`코인 ${st.coins}`);
    this.hud.target.setText(`목표 ${fmt(st.target)}`);
    this.drawSets();
    this.drawScore();
    this.drawCharms();
  }

  /** Big "sets left" strip on top of the hand tray: one pip per set, the current set shows its pieces. */
  drawSets() {
    const st = this.st;
    if (!this.setsG) {
      this.setsG = this.add.graphics().setDepth(2);
      this.setsLabel = text(this, 40, HAND_Y - 90, '', 30).setOrigin(0, 0.5).setDepth(2);
    }
    const total = SETS_PER_ROUND - (st.charms.includes('greed') ? 1 : 0);
    const inHand = st.hand.filter(Boolean).length;
    const left = st.setsLeft + (inHand ? 1 : 0);
    const last = left <= 1 && st.phase === 'play';
    this.setsLabel.setText(last ? '마지막 묶음!' : `남은 묶음 ${left}`).setColor(last ? C.boss : C.text);
    const g = this.setsG;
    g.clear();
    const pw = 52;
    const ph = 38;
    const gap = 8;
    const x0 = W - 44 - total * pw - (total - 1) * gap;
    const y = HAND_Y - 109;
    // left to right: the set in hand first, then the ones still to come, then used ones
    for (let k = 0; k < total; k++) {
      const x = x0 + k * (pw + gap);
      if (k >= left) {
        g.lineStyle(3, C.ink, 0.25).strokeRect(x, y, pw, ph);
        continue;
      }
      const current = k === 0 && inHand > 0;
      g.fillStyle(C.ink, 1).fillRect(x + 4, y + 4, pw, ph);
      g.fillStyle(last ? C.mult : current ? C.goldN : C.chips, 1).fillRect(x, y, pw, ph);
      g.lineStyle(3, C.ink, 1).strokeRect(x, y, pw, ph);
      // three little pieces per set; the set in hand shows only what is left
      const n = current ? inHand : 3;
      for (let j = 0; j < 3; j++) g.fillStyle(j < n ? C.paper : C.ink, j < n ? 1 : 0.3).fillRect(x + 9 + j * 13, y + 13, 9, 12);
    }
    if (last && !this.setsPulse) {
      this.setsPulse = this.tweens.add({ targets: this.setsLabel, scale: 1.12, yoyo: true, repeat: -1, duration: 380, ease: 'Sine.inOut' });
    } else if (!last && this.setsPulse) {
      this.setsPulse.stop();
      this.setsPulse = undefined;
      this.setsLabel.setScale(1);
    }
  }

  drawScore() {
    const st = this.st;
    this.hud.score.setText(fmt(this.shownScore));
    const g = this.barG;
    g.clear();
    g.fillStyle(C.paper, 1).fillRect(30, 134, W - 60, 14);
    const f = Math.min(1, this.shownScore / st.target);
    if (f > 0) g.fillStyle(f >= 1 ? C.green : C.goldN, 1).fillRect(30, 134, (W - 60) * f, 14);
    // tick marks every 10%
    g.fillStyle(C.ink, 0.35);
    for (let k = 1; k < 10; k++) g.fillRect(30 + ((W - 60) * k) / 10, 134, 2, 14);
    g.lineStyle(3, C.ink, 1).strokeRect(30, 134, W - 60, 14);
  }

  drawCharms() {
    this.charmLayer.removeAll(true);
    const w = 128;
    const gap = 8;
    const x0 = (W - (MAX_CHARMS * w + (MAX_CHARMS - 1) * gap)) / 2;
    for (let k = 0; k < MAX_CHARMS; k++) {
      const x = x0 + k * (w + gap);
      const y = 298;
      const id = this.st.charms[k];
      const g = this.add.graphics();
      if (id) box(g, x, y, w - 4, 68, C.paper, { sh: 4 });
      else {
        g.lineStyle(2, C.ink, 0.3);
        for (let d = 0; d < w - 4; d += 12) g.lineBetween(x + d, y, x + Math.min(d + 6, w - 4), y);
        for (let d = 0; d < w - 4; d += 12) g.lineBetween(x + d, y + 68, x + Math.min(d + 6, w - 4), y + 68);
        g.lineBetween(x, y, x, y + 68).lineBetween(x + w - 4, y, x + w - 4, y + 68);
      }
      this.charmLayer.add(g);
      if (!id) continue;
      const d = CHARMS[id];
      g.fillStyle(d.color, 1).fillCircle(x + 26, y + 34, 17);
      g.lineStyle(3, C.ink, 1).strokeCircle(x + 26, y + 34, 17);
      const ic = text(this, x + 26, y + 35, d.icon, d.icon.length > 1 ? 15 : 19, '#2a1f17').setOrigin(0.5);
      const nm = text(this, x + 48, y + 34, d.name, d.name.length > 3 ? 16 : 19).setOrigin(0, 0.5);
      if (nm.width > w - 52) nm.setScale((w - 52) / nm.width);
      const extra = id === 'ember' && this.st.ember > 0 ? `+${this.st.ember}` : id === 'piggy' && this.st.piggy > 0 ? `+${fmtMult(this.st.piggy)}` : '';
      const ex = extra ? text(this, x + w - 8, y + 64, extra, 16, C.gold).setOrigin(1, 1) : null;
      const zone = this.add.zone(x + w / 2, y + 36, w, 72).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.showTip(d.name, d.desc, d.color));
      this.charmLayer.add([ic, nm, zone, ...(ex ? [ex] : [])]);
    }
  }

  showTip(title: string, body: string, color: number) {
    this.tip?.destroy();
    const c = this.add.container(W / 2, BY + 90).setDepth(40);
    const t = text(this, 0, 18, body, 24, C.text, false).setOrigin(0.5, 0).setWordWrapWidth(560).setLineSpacing(6);
    const h = t.height + 80;
    const g = this.add.graphics();
    box(g, -310, -30, 620, h, C.paper);
    g.fillStyle(color, 1).fillRect(-307, -27, 614, 10);
    const tt = text(this, 0, -8, title, 28, C.text).setOrigin(0.5, 0);
    t.y = 30;
    c.add([g, tt, t]);
    this.tip = c;
    this.time.delayedCall(2600, () => {
      if (this.tip === c) {
        c.destroy();
        this.tip = undefined;
      }
    });
  }

  // ───────────────────────── board & hand ─────────────────────────

  refresh() {
    this.drawBoard(this.st.board);
    this.drawHand();
    this.refreshHud();
  }

  drawCell(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, cell: Cell, alpha = 1) {
    const pad = Math.max(2, size * 0.05);
    const lw = Math.max(2, Math.round(size * 0.045));
    const col = cell.stone ? STONE : BLOCK[cell.color];
    const s = size - pad * 2;
    // flat printed tile: ink outline, a darker bottom/right edge, no gloss
    g.fillStyle(C.ink, alpha).fillRect(x + pad, y + pad, s, s);
    g.fillStyle(Phaser.Display.Color.IntegerToColor(col).darken(22).color, alpha).fillRect(x + pad + lw, y + pad + lw, s - lw * 2, s - lw * 2);
    g.fillStyle(col, alpha).fillRect(x + pad + lw, y + pad + lw, s - lw * 2 - size * 0.08, s - lw * 2 - size * 0.08);
    if (!cell.stone && cell.bomb === undefined) {
      // tiny printed dot pattern so tiles feel like paper chips, not glass
      g.fillStyle(C.ink, 0.16 * alpha);
      const st = size * 0.2;
      for (let dy = st; dy < s - st * 0.6; dy += st) for (let dx = st; dx < s - st * 0.6; dx += st) g.fillRect(x + pad + dx, y + pad + dy, Math.max(1, size * 0.03), Math.max(1, size * 0.03));
    }
    if (cell.stone) {
      g.lineStyle(Math.max(1, size * 0.04), C.ink, alpha);
      g.lineBetween(x + size * 0.3, y + size * 0.25, x + size * 0.5, y + size * 0.5);
      g.lineBetween(x + size * 0.5, y + size * 0.5, x + size * 0.42, y + size * 0.78);
      g.lineBetween(x + size * 0.5, y + size * 0.5, x + size * 0.75, y + size * 0.6);
    }
    if (cell.bomb !== undefined) {
      g.fillStyle(C.ink, alpha).fillCircle(x + size / 2, y + size / 2 + size * 0.04, size * 0.3);
      g.fillStyle(C.paper, 0.5 * alpha).fillRect(x + size * 0.36, y + size * 0.4, size * 0.08, size * 0.08);
      g.lineStyle(Math.max(2, size * 0.05), C.ink, alpha);
      g.lineBetween(x + size * 0.62, y + size * 0.28, x + size * 0.74, y + size * 0.14);
      g.fillStyle(0xe8582a, alpha).fillCircle(x + size * 0.76, y + size * 0.12, size * 0.08);
    }
  }

  drawBoard(board: (Cell | null)[]) {
    const g = this.boardG;
    g.clear();
    box(g, BX - 12, BY - 12, CELL * N + 24, CELL * N + 24, C.panel, { sh: 8, line: 4 });
    for (let i = 0; i < N * N; i++) {
      const x = BX + (i % N) * CELL;
      const y = BY + Math.floor(i / N) * CELL;
      g.fillStyle(C.panel2, 1).fillRect(x + 4, y + 4, CELL - 8, CELL - 8);
      g.fillStyle(C.ink, 0.1).fillRect(x + 4, y + 4, CELL - 8, 4);
      const cell = board[i];
      const t = this.bombTexts[i];
      if (cell) this.drawCell(g, x, y, CELL, cell);
      if (cell?.bomb !== undefined) {
        t.setText(String(cell.bomb)).setVisible(true).setColor(cell.bomb <= 1 ? '#ff6a4d' : cell.bomb <= 2 ? '#ffc23d' : '#faf3e3');
      } else t.setVisible(false);
    }
  }

  drawPiece(g: Phaser.GameObjects.Graphics, p: Piece, x: number, y: number, size: number, alpha = 1) {
    p.shape.forEach(([c, r], k) => {
      const cell: Cell = { color: p.color };
      if (k === p.bombAt) cell.bomb = 0;
      this.drawCell(g, x + c * size, y + r * size, size, cell, alpha);
    });
  }

  handOrigin(slot: number, p: Piece) {
    const { w, h } = shapeSize(p.shape);
    return { x: HAND_X[slot] - (w * MINI) / 2, y: HAND_Y + 18 - (h * MINI) / 2 };
  }

  drawHand() {
    const g = this.handG;
    g.clear();
    box(g, 20, HAND_Y - 115, W - 46, 226, C.panel, { sh: 6 });
    g.lineStyle(3, C.ink, 0.5).lineBetween(34, HAND_Y - 66, W - 40, HAND_Y - 66);
    g.lineStyle(2, C.ink, 0.25).lineBetween(255, HAND_Y - 56, 255, HAND_Y + 96).lineBetween(470, HAND_Y - 56, 470, HAND_Y + 96);
    this.st.hand.forEach((p, slot) => {
      if (!p || this.drag?.slot === slot) return;
      const o = this.handOrigin(slot, p);
      const fits = this.fitsSomewhere(p);
      this.drawPiece(g, p, o.x, o.y, MINI, fits ? 1 : 0.3);
    });
  }

  fitsSomewhere(p: Piece) {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (canPlace(this.st.board, p, c, r)) return true;
    return false;
  }

  // ───────────────────────── input ─────────────────────────

  world(p: Phaser.Input.Pointer) {
    return this.cameras.main.getWorldPoint(p.x, p.y);
  }

  onDown(ptr: Phaser.Input.Pointer) {
    if (this.busy || this.overlay || this.st.phase !== 'play') return;
    const p = this.world(ptr);
    if (p.y < HAND_Y - 115 || p.y > HAND_Y + 130) return;
    const slot = p.x < 240 ? 0 : p.x < 480 ? 1 : 2;
    if (!this.st.hand[slot]) return;
    this.tip?.destroy();
    this.tip = undefined;
    this.drag = { slot, c: -1, r: -1, ok: false };
    sfx.pick();
    this.drawHand();
    this.onMove(ptr);
  }

  onMove(ptr: Phaser.Input.Pointer) {
    if (!this.drag) return;
    const piece = this.st.hand[this.drag.slot]!;
    const p = this.world(ptr);
    const { w, h } = shapeSize(piece.shape);
    const px = p.x - (w * CELL) / 2;
    const py = p.y - h * CELL - DRAG_LIFT + CELL;
    const c = Math.round((px - BX) / CELL);
    const r = Math.round((py - BY) / CELL);
    const ok = canPlace(this.st.board, piece, c, r);
    this.dragG.clear();
    this.drawPiece(this.dragG, piece, px, py, CELL, 0.95);
    if (c !== this.drag.c || r !== this.drag.r || ok !== this.drag.ok) {
      this.drag = { ...this.drag, c, r, ok };
      this.drawGhost(piece, c, r, ok);
    }
  }

  drawGhost(piece: Piece, c: number, r: number, ok: boolean) {
    const g = this.ghostG;
    g.clear();
    if (!ok) return;
    const filled = new Set<number>();
    piece.shape.forEach(([dc, dr]) => filled.add(idx(c + dc, r + dr)));
    const full = (i: number) => !!this.st.board[i] || filled.has(i);
    // highlight lines that would clear
    for (let k = 0; k < N; k++) {
      let fr = true;
      let fc = true;
      for (let j = 0; j < N; j++) {
        if (!full(idx(j, k))) fr = false;
        if (!full(idx(k, j))) fc = false;
      }
      if (fr) g.fillStyle(C.ink, 0.14).fillRect(BX, BY + k * CELL, CELL * N, CELL);
      if (fc) g.fillStyle(C.ink, 0.14).fillRect(BX + k * CELL, BY, CELL, CELL * N);
    }
    piece.shape.forEach(([dc, dr]) => {
      const x = BX + (c + dc) * CELL;
      const y = BY + (r + dr) * CELL;
      g.fillStyle(BLOCK[piece.color], 0.45).fillRect(x + 6, y + 6, CELL - 12, CELL - 12);
      g.lineStyle(3, C.ink, 0.6).strokeRect(x + 6, y + 6, CELL - 12, CELL - 12);
    });
  }

  onUp(_ptr: Phaser.Input.Pointer) {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    this.dragG.clear();
    this.ghostG.clear();
    if (!d.ok) {
      sfx.bad();
      this.drawHand();
      return;
    }
    const before = this.st.board.map((x) => (x ? { ...x } : null));
    const piece = this.st.hand[d.slot]!;
    const res = place(this.st, d.slot, d.c, d.r);
    if (!res) {
      this.drawHand();
      return;
    }
    saveRun(this.st);
    this.playMove(res, before, piece);
  }

  // ───────────────────────── move animation ─────────────────────────

  cellXY(i: number) {
    return { x: BX + (i % N) * CELL + CELL / 2, y: BY + Math.floor(i / N) * CELL + CELL / 2 };
  }

  playMove(res: MoveResult, before: (Cell | null)[], piece: Piece) {
    this.busy = true;
    sfx.place();
    // the board as it looked right after placing, for the clearing animation
    const mid = before.slice();
    res.placed.forEach((i, k) => (mid[i] = { color: piece.color, ...(k === piece.bombAt ? { bomb: 1 } : {}) }));
    this.drawBoard(this.st.board);
    this.drawHand();
    this.drawSets();

    // pop the placed cells (those that did not clear)
    for (const i of res.placed) {
      if (res.cleared.includes(i)) continue;
      const { x, y } = this.cellXY(i);
      const flash = this.add.rectangle(x, y, CELL - 8, CELL - 8, C.paper, 0.8);
      this.tweens.add({ targets: flash, alpha: 0, scale: 1.2, duration: 220, onComplete: () => flash.destroy() });
    }

    const lines = res.rows.length + res.cols.length;
    if (lines === 0) {
      this.setCalc(res.chips, 1);
      this.countScore(() => this.afterMove(res));
      return;
    }

    sfx.clear(this.st.combo - 1, lines);
    for (const i of res.cleared) {
      const cell = mid[i];
      if (!cell) continue;
      const { x, y } = this.cellXY(i);
      const g = this.add.graphics({ x: x - CELL / 2, y: y - CELL / 2 });
      this.drawCell(g, 0, 0, CELL, { ...cell, bomb: undefined });
      const col = cell.stone ? STONE : BLOCK[cell.color];
      this.tweens.add({
        targets: g,
        alpha: 0,
        x: x - CELL / 2 + CELL * 0.1,
        y: y - CELL / 2 + CELL * 0.1,
        scale: 0.8,
        duration: 380,
        delay: 40 + ((i % N) + Math.floor(i / N)) * 12,
        onStart: () => {
          this.particles.setParticleTint(col);
          this.particles.explode(5, x, y);
        },
        onComplete: () => g.destroy(),
      });
    }
    // line flash
    for (const r of res.rows) this.lineFlash(BX, BY + r * CELL, CELL * N, CELL);
    for (const c of res.cols) this.lineFlash(BX + c * CELL, BY, CELL, CELL * N);

    res.explosions.forEach((ex, k) => {
      this.time.delayedCall(180 + k * 160, () => this.explosion(ex.at));
    });

    this.time.delayedCall(260 + res.explosions.length * 160, () => this.playSteps(res));
  }

  lineFlash(x: number, y: number, w: number, h: number) {
    const r = this.add.rectangle(x + w / 2, y + h / 2, w, h, C.paper, 0.85).setDepth(5);
    this.tweens.add({ targets: r, alpha: 0, scaleX: w > h ? 1.05 : 1.6, scaleY: w > h ? 1.6 : 1.05, duration: 300, onComplete: () => r.destroy() });
  }

  explosion(at: number) {
    const { x, y } = this.cellXY(at);
    sfx.boom();
    const ring = this.add.circle(x, y, CELL * 0.5, 0xeea23a, 1).setStrokeStyle(5, C.ink).setDepth(25);
    this.tweens.add({ targets: ring, scale: 3.4, alpha: 0, duration: 420, ease: 'Cubic.out', onComplete: () => ring.destroy() });
    const core = this.add.circle(x, y, CELL * 0.6, C.paper, 1).setDepth(26);
    this.tweens.add({ targets: core, scale: 0.1, alpha: 0, duration: 260, onComplete: () => core.destroy() });
    this.particles.setParticleTint(0xd9533c);
    this.particles.explode(26, x, y);
    this.particles.setParticleTint(C.ink);
    this.particles.explode(16, x, y);
    this.cameras.main.shake(260, 0.012);
  }

  setCalc(chips: number, mult: number) {
    this.hud.chips.setText(fmt(chips));
    this.hud.mult.setText(fmtMult(Math.round(mult * 10) / 10));
  }

  bump(t: Txt, s = 1.35) {
    this.tweens.killTweensOf(t);
    t.setScale(s);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.out' });
  }

  playSteps(res: MoveResult) {
    let chips = 0;
    let add = 0;
    let mul = 1;
    let delay = 0;
    let k = 0;
    const steps = res.steps;
    steps.forEach((s) => {
      const heavy = s.kind === 'mul';
      this.time.delayedCall(delay, () => {
        if (s.kind === 'chips') chips += s.value;
        else if (s.kind === 'add') add += s.value;
        else mul *= s.value;
        this.setCalc(chips, Math.max(1, add) * mul);
        const target = s.kind === 'chips' ? this.hud.chips : this.hud.mult;
        this.bump(target, heavy ? 1.7 : 1.3);
        const sign = s.kind === 'mul' ? `×${fmtMult(s.value)}` : `+${fmtMult(s.value)}`;
        const lx = s.kind === 'chips' ? 195 : 525;
        const side = s.kind === 'chips' ? 0 : 1;
        this.pops[side]?.destroy();
        const pop = text(this, lx, 300, `${s.label} ${sign}`, heavy ? 32 : 24, heavy ? '#ffd25a' : '#faf3e3')
          .setOrigin(0.5, 0)
          .setStroke('#2a1f17', 8)
          .setDepth(35);
        this.pops[side] = pop;
        pop.setScale(0.6);
        this.tweens.add({ targets: pop, scale: 1, duration: 140, ease: 'Back.out' });
        this.tweens.add({ targets: pop, alpha: 0, delay: heavy ? 420 : 300, duration: 260, onComplete: () => pop.destroy() });
        if (heavy) {
          sfx.mul(k++);
          this.cameras.main.shake(140, 0.004 + Math.min(0.012, mul * 0.0006));
        } else sfx.step(k++);
      });
      delay += heavy ? 300 : 120;
    });
    this.time.delayedCall(delay + 60, () => {
      this.setCalc(res.chips, res.mult);
      this.slam(res);
    });
  }

  /** Chips and mult smash together into the gain, which then flies up into the score as tokens. */
  slam(res: MoveResult) {
    const cy = 240;
    const ghosts = [this.hud.chips, this.hud.mult].map((t) =>
      text(this, t.x, t.y, t.text, 50, '#faf3e3').setOrigin(0.5).setStroke('#2a1f17', 8).setDepth(37),
    );
    this.hud.chips.setAlpha(0.25);
    this.hud.mult.setAlpha(0.25);
    sfx.step(6);
    this.tweens.add({
      targets: ghosts,
      x: W / 2,
      y: cy,
      scale: 1.3,
      duration: 200,
      ease: 'Cubic.in',
      onComplete: () => {
        ghosts.forEach((g) => g.destroy());
        this.hud.chips.setAlpha(1);
        this.hud.mult.setAlpha(1);
        // impact ring where they meet
        const ring = this.add.circle(W / 2, cy, 40, C.paper, 1).setStrokeStyle(6, C.ink).setDepth(36);
        this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 320, ease: 'Cubic.out', onComplete: () => ring.destroy() });
        const from = this.bigGain(res.gain, cy);
        this.flyToScore(res.gain, from, () => this.afterMove(res));
      },
    });
  }

  /** The big "+1,234" number, sized and coloured by how big the hit was. Returns where tokens fly from. */
  bigGain(gain: number, y = BY + CELL * 4) {
    const lg = Math.log10(Math.max(10, gain));
    const size = Math.min(130, 44 + lg * 18);
    const color = gain >= 10000 ? '#ff6a4d' : gain >= 2000 ? '#ffc23d' : '#faf3e3';
    const t = text(this, W / 2, y, `+${fmt(gain)}`, size, color).setOrigin(0.5).setStroke('#2a1f17', 12).setShadow(6, 6, '#2a1f17', 0, true, true).setDepth(38);
    t.setScale(2.2).setAngle(-4);
    this.tweens.add({ targets: t, scale: 1, angle: 0, duration: 220, ease: 'Back.out' });
    this.tweens.add({ targets: t, alpha: 0, scale: 0.7, delay: 650, duration: 300, onComplete: () => t.destroy() });
    this.cameras.main.shake(160 + lg * 60, Math.min(0.03, 0.004 * lg));
    if (gain >= 2000) this.cameras.main.flash(160, 250, 243, 227);
    // praise stamp by size of the hit compared to the round target
    const ratio = gain / this.st.target;
    const praise = ratio >= 1 ? '폭발!!' : ratio >= 0.5 ? '대박!' : ratio >= 0.2 ? '좋아!' : '';
    if (praise) {
      const st = text(this, W / 2 + 150, y + 70, praise, ratio >= 1 ? 54 : 42, ratio >= 1 ? '#ff6a4d' : '#ffc23d')
        .setOrigin(0.5)
        .setStroke('#2a1f17', 10)
        .setAngle(-12)
        .setDepth(39)
        .setScale(3)
        .setAlpha(0);
      this.tweens.add({ targets: st, scale: 1, alpha: 1, delay: 120, duration: 180, ease: 'Cubic.in' });
      this.tweens.add({ targets: st, alpha: 0, y: st.y - 30, delay: 900, duration: 300, onComplete: () => st.destroy() });
      this.time.delayedCall(300, () => sfx.mul(5));
    }
    this.particles.setParticleTint(C.goldN);
    this.particles.explode(Math.min(60, 10 + Math.round(lg * 8)), W / 2, y);
    return { x: W / 2, y };
  }

  /** Little gold tokens fly into the score; each one ticks the score up. */
  flyToScore(gain: number, from: { x: number; y: number }, done: () => void) {
    const start = this.shownScore;
    const to = this.st.score;
    const n = Phaser.Math.Clamp(Math.round(Math.log2(Math.max(2, gain))), 4, 22);
    const scoreY = 112;
    let landed = 0;
    for (let k = 0; k < n; k++) {
      const tok = this.add.rectangle(from.x + Phaser.Math.Between(-90, 90), from.y + Phaser.Math.Between(-30, 30), 18, 18, C.goldN).setStrokeStyle(3, C.ink).setDepth(40).setAngle(Phaser.Math.Between(0, 90));
      this.tweens.add({
        targets: tok,
        x: W / 2 + Phaser.Math.Between(-30, 30),
        y: scoreY,
        angle: tok.angle + 270,
        scale: 0.6,
        delay: 260 + k * 35,
        duration: 380,
        ease: 'Cubic.in',
        onComplete: () => {
          tok.destroy();
          landed++;
          this.shownScore = Math.round(start + ((to - start) * landed) / n);
          this.drawScore();
          this.hud.score.setColor('#c8442f');
          this.bump(this.hud.score, 1.15 + Math.min(0.5, landed / n / 2));
          sfx.step(Math.min(9, Math.floor((landed / n) * 9)));
          if (landed === n) this.scoreLanded(start, to, done);
        },
      });
    }
  }

  scoreLanded(start: number, to: number, done: () => void) {
    this.shownScore = to;
    this.drawScore();
    this.bump(this.hud.score, 1.6);
    this.time.delayedCall(220, () => this.hud.score.setColor(C.text));
    this.particles.setParticleTint(C.goldN);
    this.particles.explode(18, W / 2, 112);
    // the target bar shines where it just filled
    const f0 = Math.min(1, start / this.st.target);
    const f1 = Math.min(1, to / this.st.target);
    if (f1 > f0) {
      const bar = this.add.rectangle(30 + (W - 60) * f0, 141, (W - 60) * (f1 - f0), 14, 0xffffff, 0.9).setOrigin(0, 0.5).setDepth(5);
      this.tweens.add({ targets: bar, alpha: 0, scaleY: 2.4, duration: 420, onComplete: () => bar.destroy() });
    }
    if (start < this.st.target && to >= this.st.target) {
      const st = text(this, W / 2, 175, '목표 달성!', 40, '#4f8f3e').setOrigin(0.5).setStroke('#faf3e3', 8).setDepth(41).setScale(2.5).setAngle(-6);
      this.tweens.add({ targets: st, scale: 1, duration: 200, ease: 'Back.out' });
      this.tweens.add({ targets: st, alpha: 0, delay: 900, duration: 300, onComplete: () => st.destroy() });
    }
    this.time.delayedCall(150, done);
  }

  countScore(done: () => void) {
    const from = this.shownScore;
    const to = this.st.score;
    if (to === from) {
      this.time.delayedCall(80, done);
      return;
    }
    this.tweens.addCounter({
      from,
      to,
      duration: 200,
      onUpdate: (tw) => {
        this.shownScore = Math.round(tw.getValue() ?? to);
        this.drawScore();
      },
      onComplete: () => {
        this.shownScore = to;
        this.drawScore();
        this.bump(this.hud.score, 1.15);
        done();
      },
    });
  }

  afterMove(res: MoveResult) {
    // bombs that ran out
    for (const f of res.fizzles) {
      const { x, y } = this.cellXY(f.at);
      sfx.fizzle();
      const puff = this.add.circle(x, y, CELL * 1.4, STONE, 0.7).setDepth(25);
      this.tweens.add({ targets: puff, alpha: 0, scale: 1.3, duration: 450, onComplete: () => puff.destroy() });
      this.cameras.main.shake(200, 0.006);
    }
    this.refresh();
    this.busy = false;
    if (res.newHand) {
      // slide the new hand in
      this.handG.y = 200;
      this.tweens.add({ targets: this.handG, y: 0, duration: 260, ease: 'Back.out' });
    }
    if (res.roundClear) {
      recordBest(this.st);
      this.time.delayedCall(250, () => this.roundClear());
    } else if (res.gameOver) {
      recordBest(this.st);
      this.time.delayedCall(400, () => this.showGameOver());
    }
  }

  // ───────────────────────── round flow ─────────────────────────

  banner(title: string, sub: string, color: string, hold = 1400, onDone?: () => void) {
    const c = this.add.container(W / 2, BY + CELL * 4).setDepth(60);
    const bg = this.add.graphics();
    box(bg, -W / 2 + 30, -110, W - 60, 220, C.paper, { sh: 8, line: 4 });
    bg.fillStyle(C.ink, 1).fillRect(-W / 2 + 32, -108, W - 64, 12);
    const t = text(this, 0, -26, title, 60, color).setOrigin(0.5).setStroke('#2a1f17', 10);
    const s = text(this, 0, 50, sub, 26, C.text, false).setOrigin(0.5).setWordWrapWidth(600);
    c.setAngle(-2);
    c.add([bg, t, s]);
    c.setScale(1, 0);
    this.tweens.add({ targets: c, scaleY: 1, duration: 200, ease: 'Back.out' });
    this.tweens.add({
      targets: c,
      alpha: 0,
      delay: hold,
      duration: 300,
      onComplete: () => {
        c.destroy();
        onDone?.();
      },
    });
  }

  roundIntro() {
    const st = this.st;
    if (st.boss) {
      this.busy = true;
      this.banner(`☠ ${BOSSES[st.boss].name}`, `보스 라운드 · ${BOSSES[st.boss].desc}`, '#e85a3c', 1700, () => (this.busy = false));
    } else this.banner(`라운드 ${st.round}`, `목표 ${fmt(st.target)}점`, '#eea23a', 900);
  }

  roundClear() {
    sfx.win();
    this.particles.setParticleTint(0xeea23a);
    for (let k = 0; k < 6; k++) this.time.delayedCall(k * 90, () => this.particles.explode(20, Phaser.Math.Between(120, 600), Phaser.Math.Between(420, 900)));
    this.banner('라운드 클리어!', `${fmt(this.st.score)}점 / 목표 ${fmt(this.st.target)}`, '#6fb35a', 1100, () => this.showShop());
  }

  closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
  }

  showShop() {
    this.closeOverlay();
    const st = this.st;
    const o = this.add.container(0, 0).setDepth(80);
    this.overlay = o;
    const shield = this.add.rectangle(W / 2, H / 2, W, H, C.bg, 0.97).setInteractive();
    o.add(shield);

    const won = st.won && st.round === ROUNDS;
    o.add(text(this, W / 2, 70, won ? '8라운드 돌파! 이제 끝없이' : `라운드 ${st.round} 클리어`, 44, won ? C.boss : '#4f8f3e').setOrigin(0.5));
    const rw = st.lastReward;
    if (rw)
      o.add(
        text(this, W / 2, 130, `보상 +${rw.base}  ·  남은 묶음 +${rw.sets}  ·  이자 +${rw.interest}`, 22, C.dim, false).setOrigin(0.5),
      );
    const coinT = text(this, W / 2, 180, `코인 ${st.coins}`, 40, C.gold).setOrigin(0.5);
    o.add(coinT);

    o.add(text(this, W / 2, 245, '부적 상점', 30).setOrigin(0.5));
    const full = st.charms.length >= MAX_CHARMS;
    st.shop.offers.forEach((id, k) => {
      const x = 125 + k * 235;
      const y = 285;
      const g = this.add.graphics();
      o.add(g);
      if (!id) {
        g.lineStyle(3, C.ink, 0.3).strokeRoundedRect(x - 108, y, 216, 360, 6);
        o.add(text(this, x, y + 170, '판매 완료', 24, C.dim).setOrigin(0.5));
        return;
      }
      const d = CHARMS[id];
      box(g, x - 108, y, 210, 356, C.paper, { sh: 6 });
      g.fillStyle(d.color, 1).fillRect(x - 105, y + 3, 204, 106);
      g.lineStyle(3, C.ink, 1).lineBetween(x - 105, y + 109, x + 99, y + 109);
      g.fillStyle(C.paper, 1).fillCircle(x - 3, y + 56, 36);
      g.lineStyle(4, C.ink, 1).strokeCircle(x - 3, y + 56, 36);
      o.add(text(this, x - 3, y + 57, d.icon, d.icon.length > 1 ? 28 : 36, '#2a1f17').setOrigin(0.5));
      o.add(text(this, x - 3, y + 136, d.name, 26).setOrigin(0.5));
      o.add(text(this, x - 3, y + 160, d.desc, 18, C.text, false).setOrigin(0.5, 0).setWordWrapWidth(184).setLineSpacing(4));
      const can = st.coins >= d.price && !full;
      const b = button(this, x, y + 318, 180, 64, `사기 ${d.price}`, () => {
        if (buy(st, k)) {
          sfx.coin();
          saveRun(st);
          this.refreshHud();
          this.showShop();
        } else sfx.bad();
      }, can ? C.green : C.grey, 26);
      o.add(b);
    });

    const rb = button(this, W / 2, 705, 300, 64, `새로고침 ${st.shop.reroll}`, () => {
      if (reroll(st)) {
        sfx.coin();
        saveRun(st);
        this.showShop();
      } else sfx.bad();
    }, st.coins >= st.shop.reroll ? 0x8b5ca6 : C.grey, 26);
    o.add(rb);

    o.add(text(this, W / 2, 770, full ? `내 부적 (가득 참: 눌러서 팔기)` : `내 부적 ${st.charms.length}/${MAX_CHARMS} (눌러서 팔기)`, 22, C.dim).setOrigin(0.5));
    st.charms.forEach((id, k) => {
      const d = CHARMS[id];
      const x = 84 + k * 138;
      const y = 830;
      const armed = this.sellArm === id;
      const g = this.add.graphics();
      box(g, x - 64, y - 34, 124, 64, armed ? 0xf0b8a8 : C.paper, { sh: 4 });
      g.fillStyle(d.color, 1).fillRect(x - 61, y - 31, 8, 58);
      const t = text(this, x, y, armed ? `팔기 +${sellPrice(id)}?` : d.name, armed ? 18 : 20, armed ? C.boss : C.text).setOrigin(0.5);
      if (t.width > 116) t.setScale(116 / t.width);
      const z = this.add.zone(x, y, 128, 68).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => {
        if (this.sellArm === id) {
          sell(st, id);
          this.sellArm = null;
          sfx.coin();
          saveRun(st);
          this.refreshHud();
        } else {
          this.sellArm = id;
          this.showTipInShop(d.name, d.desc);
        }
        this.showShop();
      });
      o.add([g, t, z]);
    });

    const nr = st.round + 1;
    const boss = isBossRound(nr) ? ' · ☠ 보스' : '';
    o.add(text(this, W / 2, 940, `다음: 라운드 ${nr} · 목표 ${fmt(targetFor(nr))}${boss}`, 24, isBossRound(nr) ? C.boss : C.text).setOrigin(0.5));
    o.add(
      button(this, W / 2, 1030, 440, 100, '다음 라운드 ▶', () => {
        this.sellArm = null;
        nextRound(st);
        saveRun(st);
        this.closeOverlay();
        this.shownScore = 0;
        this.setCalc(0, 0);
        this.refresh();
        this.handG.y = 200;
        this.tweens.add({ targets: this.handG, y: 0, duration: 300, ease: 'Back.out' });
        this.roundIntro();
      }, C.chips, 36),
    );
    if (this.sellArmTip) o.add(this.sellArmTip);
  }

  sellArmTip?: Phaser.GameObjects.Text;
  showTipInShop(name: string, desc: string) {
    this.sellArmTip = text(this, W / 2, 1120, `${name}: ${desc}`, 20, C.dim, false).setOrigin(0.5, 0).setWordWrapWidth(640);
    const t = this.sellArmTip;
    this.time.delayedCall(2500, () => {
      if (this.sellArmTip === t) this.sellArmTip = undefined;
      t.destroy();
    });
  }

  showGameOver() {
    this.closeOverlay();
    sfx.lose();
    const st = this.st;
    saveRun(null);
    const o = this.add.container(0, 0).setDepth(80);
    this.overlay = o;
    o.add(this.add.rectangle(W / 2, H / 2, W, H, C.bg, 0.97).setInteractive());
    o.add(text(this, W / 2, 300, st.won ? '대단한 판이었어요' : '게임 오버', 64, st.won ? C.gold : C.boss).setOrigin(0.5));
    const lines = [
      `라운드 ${st.round}${st.score < st.target ? ` (목표 ${fmt(st.target)} 중 ${fmt(st.score)})` : ''}`,
      `총점 ${fmt(st.total)}`,
      `한 번에 최고 ${fmt(st.best)}`,
      `부적: ${st.charms.map((c) => CHARMS[c].name).join(', ') || '없음'}`,
    ];
    o.add(text(this, W / 2, 470, lines.join('\n'), 28, C.text, false).setOrigin(0.5, 0).setLineSpacing(18).setWordWrapWidth(620));
    o.add(button(this, W / 2, 900, 420, 100, '다시 하기', () => this.scene.start('Game', { run: newRun() }), C.green, 38));
    o.add(button(this, W / 2, 1030, 420, 90, '처음 화면', () => this.scene.start('Title'), C.grey, 30));
  }
}

