import { describe, expect, test } from 'vitest';
import { N, buy, idx, newRun, nextRound, place, type RunState } from '../src/core/game';
import type { Piece } from '../src/core/pieces';

function fresh(): RunState {
  const st = newRun(42);
  st.board = Array(N * N).fill(null);
  st.target = 1e9;
  st.boss = undefined;
  return st;
}

const dot: Piece = { shape: [[0, 0]], color: 1 };

function fillRowExcept(st: RunState, r: number, skip: number, color = 1) {
  for (let c = 0; c < N; c++) if (c !== skip) st.board[idx(c, r)] = { color };
}

describe('placing and clearing', () => {
  test('filling a row clears it and scores chips × mult', () => {
    const st = fresh();
    fillRowExcept(st, 7, 3);
    st.hand = [dot, null, dot];
    const res = place(st, 0, 3, 7)!;
    expect(res.rows).toEqual([7]);
    expect(res.cleared.length).toBe(8);
    expect(res.chips).toBe(1 + 8 * 10);
    expect(res.mult).toBe(1);
    expect(res.gain).toBe(81);
    expect(st.board.every((c) => !c)).toBe(true);
  });

  test('a piece that overlaps does not place', () => {
    const st = fresh();
    st.board[0] = { color: 0 };
    st.hand = [dot, dot, dot];
    expect(place(st, 0, 0, 0)).toBeNull();
  });

  test('a bomb inside a cleared line explodes: ×2 and clears 3x3', () => {
    const st = fresh();
    fillRowExcept(st, 4, 0);
    st.board[idx(5, 4)]!.bomb = 3;
    st.board[idx(5, 3)] = { color: 2 };
    st.board[idx(6, 5)] = { color: 2 };
    st.hand = [dot, dot, dot];
    const res = place(st, 0, 0, 4)!;
    expect(res.explosions.length).toBe(1);
    expect(st.board[idx(5, 3)]).toBeNull();
    expect(st.board[idx(6, 5)]).toBeNull();
    expect(res.mult).toBe(2);
  });

  test('chain reaction sets off neighbouring bombs', () => {
    const st = fresh();
    st.charms = ['chain'];
    fillRowExcept(st, 4, 0);
    st.board[idx(5, 4)]!.bomb = 3;
    st.board[idx(6, 5)] = { color: 2, bomb: 3 };
    st.hand = [dot, dot, dot];
    const res = place(st, 0, 0, 4)!;
    expect(res.explosions.length).toBe(2);
    expect(res.mult).toBe(4);
  });

  test('a bomb that runs out turns empty neighbours to stone', () => {
    const st = fresh();
    st.board[idx(3, 3)] = { color: 1, bomb: 1 };
    st.hand = [dot, dot, dot];
    const res = place(st, 0, 0, 0)!;
    expect(res.fizzles.length).toBe(1);
    expect(st.board[idx(3, 3)]?.stone).toBe(true);
    expect(st.board[idx(4, 4)]?.stone).toBe(true);
  });

  test('ember stacks across moves', () => {
    const st = fresh();
    st.charms = ['ember'];
    fillRowExcept(st, 0, 0);
    st.board[idx(4, 0)]!.bomb = 4;
    st.hand = [dot, dot, dot];
    place(st, 0, 0, 0);
    expect(st.ember).toBe(1);
    fillRowExcept(st, 7, 0);
    const res = place(st, 1, 0, 7)!;
    // 1 line + 1 combo + 1 ember = 3
    expect(res.mult).toBe(3);
  });
});

describe('rounds and shop', () => {
  test('reaching the target opens the shop and pays coins', () => {
    const st = fresh();
    st.target = 50;
    const coins = st.coins;
    fillRowExcept(st, 0, 0);
    st.hand = [dot, dot, dot];
    const res = place(st, 0, 0, 0)!;
    expect(res.roundClear).toBe(true);
    expect(st.phase).toBe('shop');
    expect(st.coins).toBeGreaterThan(coins);
    st.coins = 100;
    expect(buy(st, 0)).toBe(true);
    expect(st.charms.length).toBe(1);
    nextRound(st);
    expect(st.round).toBe(2);
    expect(st.phase).toBe('play');
    expect(st.hand.every(Boolean)).toBe(true);
  });

  test('running out of sets below the target ends the run', () => {
    const st = fresh();
    st.setsLeft = 0;
    st.hand = [dot, null, null];
    const res = place(st, 0, 0, 0)!;
    expect(res.gameOver).toBe(true);
    expect(st.phase).toBe('over');
  });
});
