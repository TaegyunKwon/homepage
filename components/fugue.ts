import bars from '../data/fugue.json';

export const eighth = 60 / (92 * 4);
export const length = bars.length * 8;
export const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
export const colors = ['#72fabb', '#8dbdff', '#ffbb80'];
export const parts = ['Upper', 'Middle', 'Lower'];
export const subjects = [
  [1, 0],
  [5, 1],
  [11, 2],
  [21, 1],
  [25, 1],
  [33, 1],
  [37, 0],
  [47, 0],
  [51, 2],
  [62, 0],
  [70, 1],
  [72, 0],
  [76, 2],
  [79, 0],
  [96, 0],
];
export const entries = [
  {
    bar: 1,
    label: 'Subject',
    text: 'The upper voice makes 23 attacks in four bars. Count eight As, seven C♯s and eight Es.',
  },
  {
    bar: 5,
    label: 'Answer',
    text: 'The middle voice moves all 23 notes down five semitones. The rhythm stays intact.',
  },
  {
    bar: 11,
    label: 'Three voices',
    text: 'The lower voice takes the subject. All three voices play, but A, C♯ and E sound together on just 6 of 32 eighth notes.',
  },
  {
    bar: 21,
    label: 'Minor shift',
    text: 'Move the subject down three semitones. Lower its seven thirds one more semitone, from A♯ to A, to hear F♯ minor.',
  },
  {
    bar: 25,
    label: 'Second minor',
    text: 'The next four bars keep to C♯ minor. The two minor triads share C♯.',
  },
  {
    bar: 33,
    label: 'Exchange',
    text: 'The middle voice takes the A major subject. Four bars later the upper voice answers in E.',
  },
  {
    bar: 43,
    label: 'C natural',
    text: 'The first pitch outside the A major scale is C natural. A minor gives way to F and B♭.',
  },
  {
    bar: 47,
    label: 'F major',
    text: 'The subject changes hands. Follow its opening F and C as the upper line takes over.',
  },
  {
    bar: 51,
    label: 'B♭ major',
    text: 'The lower voice plays all 23 notes of the opening subject, now 23 semitones lower.',
  },
  {
    bar: 58,
    label: 'Fragments',
    text: 'Short echoes of the opening climb pass between voices before the return to A.',
  },
  {
    bar: 62,
    label: 'Pedal E',
    text: 'The opening line returns at its original pitch. A low E holds the floor for eight bars as the chords above it change.',
  },
  {
    bar: 70,
    label: 'Stretto',
    text: 'The lower voice follows the middle one just four eighth notes later. Only one eighth of the subject has passed.',
  },
  {
    bar: 79,
    label: 'Return',
    text: 'The upper voice starts on E. The returning theme draws the three lines back into A major.',
  },
  {
    bar: 86,
    label: 'Pedal F♯',
    text: 'Listen for A♯ becoming A natural over a low F♯. Changing just one pitch class flips major to minor.',
  },
  {
    bar: 96,
    label: 'Coda',
    text: 'A low A underpins the closing four bars. The upper voices settle on C♯ and E.',
  },
];

// Five page stops, with intermediate entries for shorter scroll gestures.
const paths = [
  [1, 5, 11, 21],
  [21, 25, 33, 43, 47],
  [47, 51, 58, 62],
  [62, 70, 79, 86, 96],
];
export function scoreIndex(position: number) {
  const page = Math.min(3, Math.floor(position));
  const path = paths[page];
  return (path[Math.round((position - page) * (path.length - 1))] - 1) * 8;
}

export function harmony(step: number) {
  const symbol = bars[Math.floor(step / 8)].chords[step % 8];
  const minor = symbol.endsWith('m');
  const root = names.indexOf(symbol.replace(/m$/, ''));
  const pcs = [root, (root + (minor ? 3 : 4)) % 12, (root + 7) % 12];
  const spellings: Record<string, string[]> = {
    'C#': ['C♯', 'E♯', 'G♯'],
    'F#': ['F♯', 'A♯', 'C♯'],
    Bbm: ['B♭', 'D♭', 'F'],
  };
  return {
    symbol: symbol.replace('#', '♯').replace('b', '♭'),
    pcs,
    minor,
    labels: spellings[symbol] ?? pcs.map((i) => names[i].replace('#', '♯').replace('b', '♭')),
  };
}

export const score = bars.flatMap(({ notes }, i) =>
  notes.map(([offset, part, pitch, duration, velocity]) => {
    const entry = subjects.find(([b]) => i >= b - 1 && i < b + 3);
    // In bar 47 the middle voice hands the subject to the upper voice.
    const lead = i === 46 && offset < 4 ? part === 1 : entry?.[1] === part;
    const level = (velocity / 100) * (0.39 + (lead ? 0.105 : 0) + (offset === 0 ? 0.026 : 0));
    return { step: i * 8 + offset, part, pitch, duration, level };
  }),
);
export const attacks = Array.from({ length }, () => [] as typeof score);
export const sounding = Array.from({ length }, () => new Set<number>());
for (const note of score) {
  attacks[note.step].push(note);
  for (let t = note.step; t < note.step + note.duration; t++) sounding[t].add(note.pitch % 12);
}
