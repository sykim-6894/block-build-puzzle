import { writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { newRun } from '../src/core/game';
import { playRun } from './bot';

test('balance', () => {
  const out: string[] = [];
  for (const buyCharms of [false, true]) {
    const reached: number[] = [];
    const bests: number[] = [];
    const charms: Record<string, number> = {};
    const causes = { target: 0, stuck: 0 };
    for (let s = 1; s <= 30; s++) {
      const st = playRun(newRun(s * 7919), buyCharms);
      reached.push(st.phase === 'over' ? st.round : st.round + 1);
      if (st.phase === 'over') causes[st.hand.every((h) => !h) ? 'target' : 'stuck']++;
      bests.push(st.best);
      for (const c of st.charms) charms[c] = (charms[c] ?? 0) + 1;
    }
    reached.sort((a, b) => a - b);
    bests.sort((a, b) => a - b);
    const hist: Record<number, number> = {};
    for (const r of reached) hist[r] = (hist[r] ?? 0) + 1;
    out.push([buyCharms ? 'WITH charms' : 'NO charms', 'died at round:', JSON.stringify(hist), 'median best move', bests[15], JSON.stringify(causes), JSON.stringify(charms)].join(' '));
  }
  writeFileSync('sim/out.txt', out.join('\n'));
}, 600000);
