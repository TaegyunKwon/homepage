import { score, length, subjects } from './fugue';

// Arco's breath principle: one continuous preparation before an entry,
// then let the whole phrase carry the movement. Units are eighth notes.
const entries = [
  ...subjects.map(([bar, part]) => [(bar - 1) * 8, bar === 47 ? 1 : part]),
  [69 * 8 + 4, 2],
].map(([step, voice]) => {
  // The bass is tied across the barline at m.76.
  const note = score.find((n) => n.part === voice && n.step <= step && n.step + n.duration > step);
  return { step, pitch: note ? note.pitch % 12 : -1 };
});
const smooth = (t: number) => t * t * t * (10 + t * (-15 + 6 * t));
export function gesture(position?: number) {
  if (position == null) return { pickup: 0, arch: 0, settle: 0, pitch: -1 };
  let arch = 0,
    pickup = 0,
    pitch = -1;
  for (const entry of entries) {
    const age = position - entry.step;
    if (age >= 0 && age < 32) arch = Math.max(arch, Math.sin((Math.PI * age) / 32) ** 2);
    if (age >= -4 && age < 0) {
      pitch = entry.pitch;
      const t = 1 + age / 4;
      pickup = t < 0.54 ? smooth(t / 0.54) : smooth((1 - t) / 0.46);
    }
  }
  const settle = smooth(Math.min(1, Math.max(0, (position - length + 24) / 24)));
  return { pickup, arch, settle, pitch };
}
