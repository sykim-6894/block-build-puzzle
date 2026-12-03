import { CHARMS, CHARM_IDS, MAX_CHARMS, type CharmId } from './charms';
import { SHAPES, type Piece } from './pieces';
import { int, next, pick, weighted } from './rng';

export const N = 8;
export const ROUNDS = 8;
export const SETS_PER_ROUND = 6;
export const BOMB_FUSE = 5;
export const BOMB_CHANCE = 0.22;
export const CELL_CHIPS = 10;
export const COLORS = 5;

// Round targets. After round 8 the run keeps going (endless) and targets grow ×3.
export const TARGETS = [200, 450, 900, 1800, 3500, 7000, 14000, 28000];

export function targetFor(round: number): number {
  if (round <= TARGETS.length) return TARGETS[round - 1];
  return Math.round(TARGETS[TARGETS.length - 1] * Math.pow(3, round - TARGETS.length));
}

export type BossId = 'stones' | 'powderSmell' | 'heavy' | 'halfMult';
export const BOSSES: Record<BossId, { name: string; desc: string }> = {
  stones: { name: '돌무더기', desc: '돌 칸 8개를 깔고 시작' },
  powderSmell: { name: '화약 냄새', desc: '폭탄이 아주 자주 나오고 3턴 만에 터짐' },
  heavy: { name: '무거운 조각', desc: '1~2칸짜리 작은 조각이 안 나옴' },
  halfMult: { name: '반쪽 배수', desc: '최종 배수가 절반' },
};
export const BOSS_IDS = Object.keys(BOSSES) as BossId[];

export function isBossRound(round: number): boolean {
  return round % 3 === 0 || round === ROUNDS;
}

export interface Cell {
  color: number;
  bomb?: number; // turns left
  stone?: boolean;
}

export interface RunState {
  v: 1;
  rng: number;
  round: number;
  target: number;
  score: number; // this round
  total: number; // whole run
  best: number; // best single move
  board: (Cell | null)[];
  hand: (Piece | null)[];
  setsLeft: number; // sets still to come after the current hand
  combo: number;
  coins: number;
  charms: CharmId[];
  ember: number; // stacked by 불씨
  piggy: number; // bonus mult for this round from 저금통
  boss?: BossId;
  phase: 'play' | 'shop' | 'over';
  won: boolean; // reached the end of round 8 once
  shop: { offers: (CharmId | null)[]; reroll: number };
  lastReward?: { base: number; sets: number; interest: number };
}

export interface ScoreStep {
  label: string;
  kind: 'chips' | 'add' | 'mul';
  value: number;
}

export interface MoveResult {
  placed: number[];
  rows: number[];
  cols: number[];
  cleared: number[];
  explosions: { at: number; area: number[] }[];
  fizzles: { at: number; stones: number[] }[];
  steps: ScoreStep[];
  chips: number;
  mult: number;
  gain: number;
  roundClear: boolean;
  gameOver: boolean;
  newHand: boolean;
}

export const idx = (c: number, r: number) => r * N + c;
export const col = (i: number) => i % N;
export const row = (i: number) => Math.floor(i / N);

export function has(st: RunState, id: CharmId): boolean {
  return st.charms.includes(id);
}

export function newRun(seed = Date.now()): RunState {
  const st: RunState = {
    v: 1,
    rng: seed | 0,
    round: 1,
    target: targetFor(1),
    score: 0,
    total: 0,
    best: 0,
    board: Array(N * N).fill(null),
    hand: [null, null, null],
    setsLeft: 0,
    combo: 0,
    coins: 4,
    charms: [],
    ember: 0,
    piggy: 0,
    phase: 'play',
    won: false,
    shop: { offers: [], reroll: 2 },
  };
  startRound(st);
  return st;
}

function setsFor(st: RunState): number {
  return SETS_PER_ROUND - (has(st, 'greed') ? 1 : 0);
}

export function startRound(st: RunState): void {
  st.target = targetFor(st.round);
  st.score = 0;
  st.combo = 0;
  st.board = Array(N * N).fill(null);
  st.boss = isBossRound(st.round) ? pick(st, BOSS_IDS) : undefined;
  if (st.boss === 'stones') {
    let placed = 0;
    while (placed < 8) {
      const i = int(st, N * N);
      if (!st.board[i]) {
        st.board[i] = { color: 0, stone: true };
        placed++;
      }
    }
  }
  st.setsLeft = setsFor(st) - 1;
  st.phase = 'play';
  dealHand(st);
}

function bombChance(st: RunState): number {
  let p = BOMB_CHANCE;
  if (has(st, 'powder')) p *= 2;
  if (st.boss === 'powderSmell') p = Math.max(p, 0.5);
  return Math.min(p, 0.8);
}

export function fuseLength(st: RunState): number {
  let f = BOMB_FUSE;
  if (has(st, 'shortFuse')) f -= 2;
  if (st.boss === 'powderSmell') f = Math.min(f, 3);
  return f;
}

function randomPiece(st: RunState): Piece {
  const pool = SHAPES.filter((s) => !(st.boss === 'heavy' && s.small)).map((s) => ({ w: s.w, v: s.shape }));
  const shape = weighted(st, pool);
  const piece: Piece = { shape, color: int(st, COLORS) };
  if (shape.length >= 2 && next(st) < bombChance(st)) piece.bombAt = int(st, shape.length);
  return piece;
}

export function dealHand(st: RunState): void {
  // Try a few times to deal a hand where at least one piece fits.
  for (let tries = 0; tries < 20; tries++) {
    st.hand = [randomPiece(st), randomPiece(st), randomPiece(st)];
    if (st.hand.some((p) => p && canPlaceAnywhere(st.board, p))) return;
  }
}

export function canPlace(board: (Cell | null)[], p: Piece, c: number, r: number): boolean {
  for (const [dc, dr] of p.shape) {
    const x = c + dc;
    const y = r + dr;
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    if (board[idx(x, y)]) return false;
  }
  return true;
}

export function canPlaceAnywhere(board: (Cell | null)[], p: Piece): boolean {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (canPlace(board, p, c, r)) return true;
  return false;
}

export function anyMove(st: RunState): boolean {
  return st.hand.some((p) => p && canPlaceAnywhere(st.board, p));
}

function area3(i: number): number[] {
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      const x = col(i) + dc;
      const y = row(i) + dr;
      if (x >= 0 && y >= 0 && x < N && y < N) out.push(idx(x, y));
    }
  return out;
}

const isEdge = (i: number) => col(i) === 0 || row(i) === 0 || col(i) === N - 1 || row(i) === N - 1;

/** Place hand[slot] with its top-left at (c, r). Returns null if it does not fit. */
export function place(st: RunState, slot: number, c: number, r: number): MoveResult | null {
  const p = st.hand[slot];
  if (st.phase !== 'play' || !p || !canPlace(st.board, p, c, r)) return null;
  const b = st.board;
  const placed: number[] = [];
  p.shape.forEach(([dc, dr], k) => {
    const i = idx(c + dc, r + dr);
    b[i] = { color: p.color };
    if (k === p.bombAt) b[i]!.bomb = fuseLength(st) + 1; // +1: this move's tick does not count
    placed.push(i);
  });
  st.hand[slot] = null;

  // 1. full lines
  const rows: number[] = [];
  const cols: number[] = [];
  for (let k = 0; k < N; k++) {
    let fr = true;
    let fc = true;
    for (let j = 0; j < N; j++) {
      if (!b[idx(j, k)]) fr = false;
      if (!b[idx(k, j)]) fc = false;
    }
    if (fr) rows.push(k);
    if (fc) cols.push(k);
  }
  const lines = rows.length + cols.length;
  const cleared = new Set<number>();
  for (const y of rows) for (let x = 0; x < N; x++) cleared.add(idx(x, y));
  for (const x of cols) for (let y = 0; y < N; y++) cleared.add(idx(x, y));

  // mono check before anything is removed
  let monoLines = 0;
  const lineCells: number[][] = [
    ...rows.map((y) => Array.from({ length: N }, (_, x) => idx(x, y))),
    ...cols.map((x) => Array.from({ length: N }, (_, y) => idx(x, y))),
  ];
  for (const cells of lineCells) {
    const first = b[cells[0]]!;
    if (cells.every((i) => !b[i]!.stone && b[i]!.color === first.color)) monoLines++;
  }

  // 2. bombs in cleared lines explode
  const explosions: { at: number; area: number[] }[] = [];
  const queue = [...cleared].filter((i) => b[i]?.bomb !== undefined);
  const exploded = new Set<number>();
  while (queue.length) {
    const at = queue.shift()!;
    if (exploded.has(at)) continue;
    exploded.add(at);
    const area = area3(at).filter((i) => b[i]);
    explosions.push({ at, area });
    for (const i of area) {
      if (has(st, 'chain') && b[i]?.bomb !== undefined && !exploded.has(i)) queue.push(i);
      cleared.add(i);
    }
  }

  // 3. score
  const steps: ScoreStep[] = [];
  let chips = placed.length;
  steps.push({ label: '놓은 칸', kind: 'chips', value: placed.length });
  let add = 0;
  let mul = 1;
  if (lines > 0) {
    let stones = 0;
    let edgeCells = 0;
    let normal = 0;
    for (const i of cleared) {
      if (b[i]!.stone) stones++;
      else normal++;
      if (isEdge(i)) edgeCells++;
    }
    chips += normal * CELL_CHIPS;
    steps.push({ label: `지운 칸 ${normal}`, kind: 'chips', value: normal * CELL_CHIPS });
    if (has(st, 'sweeper')) {
      chips += cleared.size * 5;
      steps.push({ label: '청소부', kind: 'chips', value: cleared.size * 5 });
    }
    if (has(st, 'edge') && edgeCells) {
      chips += edgeCells * 12;
      steps.push({ label: '가장자리', kind: 'chips', value: edgeCells * 12 });
    }
    if (has(st, 'mason') && stones) {
      chips += stones * 30;
      steps.push({ label: '석공', kind: 'chips', value: stones * 30 });
    }

    add += lines;
    steps.push({ label: `${lines}줄`, kind: 'add', value: lines });
    if (st.combo > 0) {
      const v = st.combo * (has(st, 'streak') ? 2 : 1);
      add += v;
      steps.push({ label: `${st.combo + 1}연속`, kind: 'add', value: v });
    }
    if (has(st, 'ember')) st.ember += explosions.length;
    if (st.ember > 0) {
      add += st.ember;
      steps.push({ label: '불씨', kind: 'add', value: st.ember });
    }
    if (st.piggy > 0) {
      add += st.piggy;
      steps.push({ label: '저금통', kind: 'add', value: st.piggy });
    }
    if (has(st, 'bigPiece') && p.shape.length >= 5) {
      add += 3;
      steps.push({ label: '큰 조각', kind: 'add', value: 3 });
    }
    if (has(st, 'mason') && stones) {
      add += stones * 0.5;
      steps.push({ label: '석공', kind: 'add', value: stones * 0.5 });
    }

    const boom = has(st, 'shortFuse') ? 3 : 2;
    for (let k = 0; k < explosions.length; k++) {
      mul *= boom;
      steps.push({ label: '폭발!', kind: 'mul', value: boom });
    }
    if (has(st, 'cross') && rows.length && cols.length) {
      mul *= 2;
      steps.push({ label: '십자', kind: 'mul', value: 2 });
    }
    if (has(st, 'mono')) {
      for (let k = 0; k < monoLines; k++) {
        mul *= 1.5;
        steps.push({ label: '한 색깔', kind: 'mul', value: 1.5 });
      }
    }
    if (has(st, 'greed')) {
      mul *= 2;
      steps.push({ label: '탐욕', kind: 'mul', value: 2 });
    }
    for (const i of cleared) b[i] = null;
    if (has(st, 'cleanSlate') && b.every((x) => !x)) {
      mul *= 4;
      steps.push({ label: '빈 판', kind: 'mul', value: 4 });
    }
    if (st.boss === 'halfMult') {
      mul *= 0.5;
      steps.push({ label: '반쪽 배수', kind: 'mul', value: 0.5 });
    }
    st.combo++;
  } else {
    st.combo = 0;
  }
  const mult = lines > 0 ? Math.max(1, add) * mul : 1;
  const gain = Math.round(chips * mult);
  st.score += gain;
  st.total += gain;
  st.best = Math.max(st.best, gain);

  // 4. bomb fuses tick; bombs that hit zero turn their surroundings to stone
  const fizzles: { at: number; stones: number[] }[] = [];
  for (let i = 0; i < N * N; i++) {
    const cell = b[i];
    if (cell?.bomb === undefined) continue;
    cell.bomb--;
    if (cell.bomb <= 0) {
      const stones = area3(i).filter((j) => !b[j] || j === i);
      for (const j of stones) b[j] = { color: 0, stone: true };
      fizzles.push({ at: i, stones });
    }
  }

  const res: MoveResult = {
    placed,
    rows,
    cols,
    cleared: [...cleared],
    explosions,
    fizzles,
    steps,
    chips,
    mult,
    gain,
    roundClear: false,
    gameOver: false,
    newHand: false,
  };

  // 5. round end / new hand / game over
  if (st.score >= st.target) {
    res.roundClear = true;
    finishRound(st);
  } else if (st.hand.every((h) => !h)) {
    if (st.setsLeft > 0) {
      st.setsLeft--;
      dealHand(st);
      res.newHand = true;
      if (!anyMove(st)) res.gameOver = true;
    } else res.gameOver = true;
  } else if (!anyMove(st)) res.gameOver = true;
  if (res.gameOver) st.phase = 'over';
  return res;
}

function finishRound(st: RunState): void {
  const piecesLeft = st.setsLeft * 3 + st.hand.filter(Boolean).length;
  const base = 3 + Math.min(st.round, 5);
  const sets = st.setsLeft;
  const interest = Math.min(5, Math.floor(st.coins / 5));
  st.coins += base + sets + interest;
  st.lastReward = { base, sets, interest };
  st.piggy = has(st, 'piggy') ? piecesLeft * 0.5 : 0;
  if (st.round === ROUNDS) st.won = true;
  st.phase = 'shop';
  st.shop = { offers: rollOffers(st), reroll: 2 };
}

function rollOffers(st: RunState): (CharmId | null)[] {
  const pool = CHARM_IDS.filter((id) => !st.charms.includes(id));
  const out: CharmId[] = [];
  while (out.length < 3 && pool.length) {
    const k = int(st, pool.length);
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}

export function buy(st: RunState, k: number): boolean {
  const id = st.shop.offers[k];
  if (st.phase !== 'shop' || !id) return false;
  const price = CHARMS[id].price;
  if (st.coins < price || st.charms.length >= MAX_CHARMS) return false;
  st.coins -= price;
  st.charms.push(id);
  st.shop.offers[k] = null;
  return true;
}

export function sellPrice(id: CharmId): number {
  return Math.floor(CHARMS[id].price / 2);
}

export function sell(st: RunState, id: CharmId): boolean {
  const k = st.charms.indexOf(id);
  if (k < 0) return false;
  st.charms.splice(k, 1);
  st.coins += sellPrice(id);
  return true;
}

export function reroll(st: RunState): boolean {
  if (st.phase !== 'shop' || st.coins < st.shop.reroll) return false;
  st.coins -= st.shop.reroll;
  st.shop.reroll++;
  st.shop.offers = rollOffers(st);
  return true;
}

export function nextRound(st: RunState): void {
  if (st.phase !== 'shop') return;
  st.round++;
  startRound(st);
}
