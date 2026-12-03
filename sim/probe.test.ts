import { writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { newRun, place, type RunState } from '../src/core/game';
import { botMove } from './bot';

test('probe', () => {
  // play a single round many times ignoring target: how many points in 6 sets, and does board fill?
  const out: string[] = [];
  const scores: number[] = [];
  let stuck = 0;
  for (let s = 1; s <= 40; s++) {
    const st: RunState = newRun(s * 131);
    st.target = 1e12;
    let moves = 0;
    while (st.phase === 'play' && botMove(st)) moves++;
    if (moves < 18) stuck++;
    scores.push(st.score);
  }
  scores.sort((a, b) => a - b);
  out.push(`round1 pts over 6 sets: p10 ${scores[4]} median ${scores[20]} p90 ${scores[36]} stuck ${stuck}/40`);
  void place;
  writeFileSync('sim/out.txt', out.join('\n'));
});
