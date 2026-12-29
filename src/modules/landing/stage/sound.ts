/**
 * The gym's sounds, made in the browser (no files): plates on steel, a knock, the drop, a click and
 * the lockout chord. Off until the visitor turns it on.
 */

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let on = false;
const listeners = new Set<() => void>();

export const soundOn = () => on;
export const onSoundChange = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** Call from a click: browsers start audio only then. */
export function setSound(next: boolean) {
  on = next;
  if (on && !ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.5;
    const press = ctx.createDynamicsCompressor();
    out.connect(press).connect(ctx.destination);
  }
  if (ctx) void (on ? ctx.resume() : ctx.suspend());
  listeners.forEach((fn) => fn());
  if (on) plate(0, 0.6);
}

function tone(freq: number, gain: number, decay: number, at = 0, type: OscillatorType = 'sine') {
  if (!ctx || !out) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + decay + 0.02);
}

function noise(gain: number, decay: number, freq: number, q: number, at = 0) {
  if (!ctx || !out) return;
  const t = ctx.currentTime + at;
  const n = Math.floor(ctx.sampleRate * decay);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const src = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  src.buffer = buf;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.value = gain;
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

/** Plate i sliding home against the one before it; lighter plates ring higher. */
export function plate(i: number, power = 1) {
  if (!on) return;
  const base = 410 + i * 95;
  // a struck disc's partials are not whole multiples
  [1, 1.72, 2.41, 3.33, 4.6].forEach((m, k) =>
    tone(base * m, (0.22 * power) / (k + 1), 0.9 / (k * 0.6 + 1)),
  );
  noise(0.7 * power, 0.07, 2600, 0.8);
  tone(92, 0.5 * power, 0.16);
}
export function knock(power: number) {
  if (!on) return;
  tone(150, 0.4 * power, 0.12);
  noise(0.5 * power, 0.05, 900, 0.9);
  tone(620, 0.08 * power, 0.35);
}
export function floorDrop() {
  if (!on) return;
  tone(52, 1, 0.45);
  noise(1, 0.16, 240, 0.6);
  [0, 1, 2, 3].forEach((i) => tone(430 + i * 121, 0.1, 0.7, 0.012 * i));
}
export function click() {
  if (on) noise(0.35, 0.02, 3200, 1.4);
}
export function record() {
  if (!on) return;
  [392, 494, 587, 784].forEach((f, i) => tone(f, 0.16, 0.7, i * 0.07, 'triangle'));
}
