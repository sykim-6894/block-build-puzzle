/**
 * Small retro sound effects made on the fly with Web Audio, so the game needs no sound files.
 * Browsers only allow audio after the player touches or presses something: call unlockAudio then.
 */
const KEY = 'block-boom-sound';

let ctx: AudioContext | null = null;
let muted = readMuted();

function readMuted() {
  try {
    return window.localStorage.getItem(KEY) === 'off';
  } catch {
    return false;
  }
}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function soundOn() {
  return !muted;
}

export function toggleSound(): boolean {
  muted = !muted;
  try {
    window.localStorage.setItem(KEY, muted ? 'off' : 'on');
  } catch {
    // Private mode: the setting just lasts for this visit.
  }
  return !muted;
}

/** One blip: a frequency that may slide to another, with a quick fade out. */
function tone(freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; to?: number; delay?: number } = {}) {
  if (muted || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type ?? 'square';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  gain.gain.setValueAtTime(opts.vol ?? 0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** A short burst of noise, for hits. */
function noise(dur: number, vol = 0.08, delay = 0) {
  if (muted || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  src.connect(gain).connect(ctx.destination);
  src.start(t);
}

// C major-ish ladder so combos climb in pitch.
const LADDER = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];

export const sfx = {
  pick: () => tone(660, 0.04, { vol: 0.03 }),
  place: () => tone(300, 0.07, { type: 'triangle', to: 180, vol: 0.09 }),
  bad: () => tone(140, 0.12, { type: 'sawtooth', vol: 0.05 }),
  clear: (combo: number, lines: number) => {
    const base = Math.min(combo, LADDER.length - 3);
    for (let k = 0; k < Math.min(lines + 1, 4); k++) tone(LADDER[base + k] ?? 1760, 0.12, { delay: k * 0.05, vol: 0.05 });
  },
  step: (k: number) => tone(LADDER[Math.min(k, LADDER.length - 1)], 0.06, { type: 'triangle', vol: 0.06 }),
  mul: (k: number) => {
    tone(LADDER[Math.min(k + 2, LADDER.length - 1)], 0.14, { vol: 0.06 });
    tone(LADDER[Math.min(k + 4, LADDER.length - 1)] * 1.5, 0.18, { type: 'triangle', vol: 0.04, delay: 0.04 });
  },
  boom: () => {
    noise(0.35, 0.16);
    tone(120, 0.35, { type: 'sawtooth', to: 40, vol: 0.09 });
  },
  fizzle: () => {
    noise(0.2, 0.06);
    tone(200, 0.3, { type: 'square', to: 70, vol: 0.05 });
  },
  coin: () => {
    tone(988, 0.06, { vol: 0.05 });
    tone(1319, 0.12, { vol: 0.05, delay: 0.06 });
  },
  win: () => [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.2, { vol: 0.06, delay: k * 0.09 })),
  lose: () => [392, 330, 262, 196].forEach((f, k) => tone(f, 0.25, { type: 'triangle', vol: 0.07, delay: k * 0.12 })),
};
