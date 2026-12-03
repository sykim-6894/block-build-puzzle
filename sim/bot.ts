import { CHARMS } from '../src/core/charms';
import { N, buy, canPlace, nextRound, place, reroll, type RunState } from '../src/core/game';

function clone(st: RunState): RunState {
  return JSON.parse(JSON.stringify(st));
}

function holes(st: RunState): number {
  // crude: count empty cells with 2+ filled orthogonal neighbours, plus filled count
  let filled = 0;
  for (const c of st.board) if (c) filled++;
  return filled;
}

/** Greedy: try every placement of every piece, take the best by gain + board emptiness. */
export function botMove(st: RunState): boolean {
  let best: { s: number; k: number; c: number; r: number } | null = null;
  st.hand.forEach((p, k) => {
    if (!p) return;
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++) {
        if (!canPlace(st.board, p, c, r)) continue;
        const t = clone(st);
        const res = place(t, k, c, r)!;
        let s = res.gain - holes(t) * 3;
        if (res.gameOver) s -= 1e9;
        if (res.roundClear) s += 1e8;
        if (!best || s > best.s) best = { s, k, c, r };
      }
  });
  if (!best) return false;
  const b = best as { k: number; c: number; r: number };
  place(st, b.k, b.c, b.r);
  return true;
}

export function botShop(st: RunState, buyCharms: boolean): void {
  if (buyCharms) {
    for (let pass = 0; pass < 3; pass++) {
      const order = st.shop.offers
        .map((id, k) => ({ id, k }))
        .filter((o) => o.id)
        .sort((a, b) => CHARMS[b.id!].price - CHARMS[a.id!].price);
      for (const o of order) buy(st, o.k);
      if (st.charms.length < 5 && st.coins >= st.shop.reroll + 6) reroll(st);
      else break;
    }
  }
  nextRound(st);
}

export function playRun(st: RunState, buyCharms = true, maxRound = 12): RunState {
  let guard = 0;
  while (st.phase !== 'over' && st.round <= maxRound && guard++ < 5000) {
    if (st.phase === 'shop') {
      if (st.round === maxRound) break;
      botShop(st, buyCharms);
      continue;
    }
    if (!botMove(st)) break;
  }
  return st;
}
