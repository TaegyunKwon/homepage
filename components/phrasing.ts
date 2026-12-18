import tempo from '../data/tempo.json';
import take from '../data/performance.json';
import { length, subjects, score, eighth } from './fugue';

// Keep one pulse for all parts. Smooth the MIDI tempo changes over a beat
// and compress the final slowdown to suit the lower starting tempo.
export const stretch = Array.from({ length }, (_, step) => {
  let duration = 1;
  for (let i = 1; i < tempo.length; i++) {
    const [at, bpm] = tempo[i];
    if (at > step + 2) break;
    const blend = (1 - Math.cos(Math.PI * Math.min(1, (step + 2 - at) / 4))) / 2;
    duration += (Math.sqrt(tempo[0][1] / bpm) - duration) * blend;
  }
  return duration;
});

// Unlike a single lead flag, independent envelopes can overlap in stretto.
// Each entry carries the same four-bar gesture across its transpositions.
const phrasing = Array.from({ length }, () => [1, 1, 1]);
for (const [bar, part] of subjects) {
  const start = 8 * (bar - 1);
  for (let t = 0; t < 32; t++) {
    const voice = bar === 47 && t < 4 ? 1 : part;
    const arch = Math.sin((Math.PI * t) / 32);
    phrasing[start + t][voice] = 1.03 + 0.13 * arch - 0.085 * (t / 32);
  }
}
for (let t = 0; t < 12; t++) {
  // The bass imitates the opening half a bar late and then lengthens its E.
  phrasing[69 * 8 + 4 + t][2] = 1.22 - (0.16 * t) / 12;
}
export function shaping(step: number, part: number) {
  const gains = phrasing[step];
  const hasSubject = gains.some((g) => g !== 1);
  const pedal = step >= 61 * 8 && step < 69 * 8 && part === 2;
  const coda = Math.max(0, (step - 95 * 8) / 32);
  const gain = gains[part] !== 1 ? gains[part] : pedal ? 0.88 : hasSubject ? 0.93 : 1;
  return gain * (1 - 0.16 * coda * coda);
}

// Offline S2P regression, indexed in written note order. Extract a shared
// clock from the earliest onset of each sonority. The remaining differences
// are the pianist's small offsets between voices on the same beat.
const first = new Map<number, number>();
score.forEach(({ step }, i) => {
  first.set(step, Math.min(first.get(step) ?? Infinity, take[i][0]));
});
const events = Array.from(first.keys()).sort((a, b) => a - b);
const rate = new Float64Array(length).fill(1);
const end = events[events.length - 1];
const mean = (first.get(end)! - first.get(0)!) / end;
for (let i = 1; i < events.length; i++) {
  const a = events[i - 1],
    b = events[i];
  const span = (first.get(b)! - first.get(a)!) / ((b - a) * mean);
  rate.fill(Math.min(1.15, Math.max(0.85, span)), a, b);
}
// Keep the slower concert tempo and written ritardando. Blend neighbouring
// intervals to avoid an abrupt lurch at an inference window boundary.
export const pulse = stretch.map(
  (duration, i) => duration * (0.55 * rate[i] + 0.225 * ((rate[i - 1] ?? 1) + (rate[i + 1] ?? 1))),
);

export const performancePart = score.map((n, i) => {
  const [onset, velocity, held, pedal] = take[i];
  const nominal = n.duration * eighth;
  const ratio = held / (1000 * nominal);
  // Keep long bass notes audible beneath the moving upper voices.
  const min = n.duration >= 8 ? 0.84 : 0.32;
  const gate = Math.max(min, Math.min(1, 0.2 + 0.8 * ratio));
  const strength = 0.34 * (velocity / 65) ** 1.48;
  return {
    delay: Math.min(0.032, (onset - first.get(n.step)!) / 1000),
    level: (0.82 * strength + 0.18 * n.level) * shaping(n.step, n.part),
    gate,
    pedal: pedal / 1000,
  };
});
