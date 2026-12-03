// Small seeded random (mulberry32). The state is a plain number so it can be saved.
export function next(state: { rng: number }): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function int(state: { rng: number }, n: number): number {
  return Math.floor(next(state) * n);
}

export function pick<T>(state: { rng: number }, list: readonly T[]): T {
  return list[int(state, list.length)];
}

export function weighted<T>(state: { rng: number }, list: readonly { w: number; v: T }[]): T {
  const total = list.reduce((s, e) => s + e.w, 0);
  let r = next(state) * total;
  for (const e of list) {
    r -= e.w;
    if (r < 0) return e.v;
  }
  return list[list.length - 1].v;
}
