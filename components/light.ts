import observer from '../data/observer.json';

export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// Pitch classes are octave equivalent. Fold each frequency into a single
// visible octave. This is a mapping, not the wavelength of sound in air.
export function wavelength(midi: number) {
  const nm = 299792458e9 / frequency(midi);
  return nm / 2 ** Math.floor(Math.log2(nm / 380));
}

const table: Record<number, number[]> = observer.xyz;
const spectra = Array.from({ length: 12 }, (_, pitch) => {
  const nm = wavelength(60 + pitch);
  const [x, y, z] = table[Math.round(nm)];
  // XYZ to linear sRGB (D65). Retain negative components until AFTER
  // mixing. Equalise exposure so deep reds and violets are still legible.
  const r = 3.24097 * x - 1.53738 * y - 0.49861 * z;
  const g = -0.96924 * x + 1.87597 * y + 0.04156 * z;
  const b = 0.05563 * x - 0.20398 * y + 1.05697 * z;
  const gain = 1 / Math.max(r, g, b);
  return { nm, r: r * gain, g: g * gain, b: b * gain };
});

export function createLight() {
  const bands = [0, 1, 2].map(() => ({ nm: 0, r: 0, g: 0, b: 0 }));
  const lamps = new Float32Array(12 * 3);
  const energy = new Float32Array(12);
  function update(
    notes: number[],
    powers: number[],
    levels: Float32Array,
    dt: number,
    still: boolean,
  ) {
    const f = still || !bands[0].nm ? 1 : 1 - Math.exp(-dt / 0.62);
    for (let pc = 0; pc < 12; pc++) {
      const slot = notes.findIndex((n) => n % 12 === pc);
      const power = slot < 0 ? 0.6 : powers[slot];
      energy[pc] += (power - energy[pc]) * f;
      const { r, g, b } = spectra[pc];
      const intensity = energy[pc] * levels[pc];
      lamps[pc * 3] = r * intensity;
      lamps[pc * 3 + 1] = g * intensity;
      lamps[pc * 3 + 2] = b * intensity;
    }
    for (let i = 0; i < 3; i++) {
      const from = bands[i],
        to = spectra[notes[i] % 12];

      from.nm += (to.nm - from.nm) * f;
      from.r += (to.r * powers[i] - from.r) * f;
      from.g += (to.g * powers[i] - from.g) * f;
      from.b += (to.b * powers[i] - from.b) * f;
    }
  }
  return { bands, lamps, update };
}
