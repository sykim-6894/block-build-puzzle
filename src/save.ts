import type { RunState } from './core/game';

const RUN = 'block-boom-run';
const BEST = 'block-boom-best';

export function saveRun(st: RunState | null) {
  try {
    if (!st || st.phase === 'over') localStorage.removeItem(RUN);
    else localStorage.setItem(RUN, JSON.stringify(st));
  } catch {
    // private mode: no saving
  }
}

export function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(RUN);
    const st = raw ? (JSON.parse(raw) as RunState) : null;
    return st && st.v === 1 ? st : null;
  } catch {
    return null;
  }
}

export interface Best {
  total: number;
  round: number;
  move: number;
}

export function loadBest(): Best {
  try {
    return { total: 0, round: 0, move: 0, ...JSON.parse(localStorage.getItem(BEST) ?? '{}') };
  } catch {
    return { total: 0, round: 0, move: 0 };
  }
}

export function recordBest(st: RunState): Best {
  const b = loadBest();
  const n = { total: Math.max(b.total, st.total), round: Math.max(b.round, st.round), move: Math.max(b.move, st.best) };
  try {
    localStorage.setItem(BEST, JSON.stringify(n));
  } catch {
    // ignore
  }
  return n;
}
