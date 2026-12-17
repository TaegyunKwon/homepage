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

// The three canvas channels hold scalar irradiances, not display colours.
// Incoherent wavelengths add in linear light. Overlay a neutral component
// for the restrained print-like palette, then encode the display once.
const srgb = Uint8ClampedArray.from({ length: 4096 }, (_, i) => {
  const v = i / 4095;
  return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
});

export function createLight() {
  const bands = [0, 1, 2].map(() => ({ nm: 0, r: 0, g: 0, b: 0 }));
  function update(notes: number[], powers: number[], dt: number) {
    for (let i = 0; i < 3; i++) {
      const from = bands[i],
        to = spectra[notes[i] % 12];
      const f = from.nm ? 1 - Math.exp(-dt / 0.42) : 1;
      from.nm = to.nm;
      from.r += (to.r * powers[i] - from.r) * f;
      from.g += (to.g * powers[i] - from.g) * f;
      from.b += (to.b * powers[i] - from.b) * f;
    }
  }
  function expose(pixels: Uint8ClampedArray) {
    const [a, b, c] = bands;
    for (let i = 0; i < pixels.length; i += 4) {
      const u = pixels[i],
        v = pixels[i + 1],
        w = pixels[i + 2];
      if (!(u | v | w)) {
        pixels[i + 3] = 0;
        continue;
      }
      const red = u * a.r + v * b.r + w * c.r;
      const green = u * a.g + v * b.g + w * c.g;
      const blue = u * a.b + v * b.b + w * c.b;
      const white = Math.max(red, green, blue);
      const gain = 4095 / (315 + white);
      const base = white * 0.57;
      pixels[i] = srgb[Math.max(0, (base + 0.43 * red) * gain) | 0];
      pixels[i + 1] = srgb[Math.max(0, (base + 0.43 * green) * gain) | 0];
      pixels[i + 2] = srgb[Math.max(0, (base + 0.43 * blue) * gain) | 0];
    }
  }
  return { bands, update, expose };
}
