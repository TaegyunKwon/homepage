import tempo from '../data/tempo.json';
import { length, subjects } from './fugue';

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
