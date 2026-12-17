import { attacks, harmony, score, subjects } from './fugue';

// Diatonic heights in staff spaces, relative to the middle line (C♯5).
const heights: Record<number, number> = { 64: 2.5, 69: 1, 73: 0, 76: -1, 81: -2.5 };
export const opening = score
  .filter((n) => n.step < 32)
  .map((n) => ({ ...n, height: heights[n.pitch] }));

// Relight the engraving only for complete statements in one voice.
// A minor third can replace the major third without changing the staff height.
export const returns = subjects.flatMap(([bar, part]) => {
  const start = (bar - 1) * 8;
  const root = attacks[start].find((note) => note.part === part)?.pitch;
  if (root == null) return [];
  const third = harmony(start).minor ? 3 : 4;
  return opening.every(({ step, pitch }) => {
    const interval = pitch === 73 ? third : pitch - 69;
    return attacks[start + step].some((n) => n.part === part && n.pitch === root + interval);
  })
    ? [start]
    : [];
});

export function staffSlot(chord: ReturnType<typeof harmony>, pitch: number) {
  // Play an octave lower and shift by the shortest interval from A
  // to the current root. All five pitches fit the instrument's range.
  const delta = ((chord.pcs[0] + 9) % 12) - 6;
  const key = pitch - 12 + delta - Number(chord.minor && pitch === 73);
  return chord.notes.indexOf(key);
}
