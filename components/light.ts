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
  // RGB stores the live and accumulated light in linear space. Alpha is
  // the fraction from earlier strikes, used to give that light a softer edge.
  const lamps = new Float32Array(12 * 4);
  // The emitters never move. Integrating at their origins preserves each
  // pitch's colour across chords, viewport sizes and WebGL context loss.
  // Glass has two time scales. Each played key has its own envelope,
  // including repeated pitches. Old colour remains in the long exposure.
  const glass = new Float32Array(48);
  const voices: { note: number; start: number; level: number; held: number; pedal: number }[] = [];
  const touch = new Float32Array(12);
  const stored = new Float64Array(12);
  const attack = new Float64Array(12);
  let last = 0;
  function advance(time: number) {
    // Note callbacks can land just after the next RAF timestamp.
    if (time <= last) return;
    const elapsed = (time - last) / 1000;
    const decay = 2 ** (-elapsed / 7.5);
    const rise = Math.exp(-elapsed / 0.26);
    for (let i = 0; i < 12; i++) {
      stored[i] *= decay;
      attack[i] *= rise;
      if (stored[i] < 0.001) stored[i] = attack[i] = 0;
    }
    for (let i = voices.length - 1; i >= 0; i--) {
      const key = voices[i];
      if ((time - key.start) / 1000 > key.held + key.pedal + 9) voices.splice(i, 1);
    }
    last = time;
  }
  function expose(note: number, level: number, seconds: number, time: number, pedal = 0) {
    advance(time);
    const voice = { note, start: time, level, held: seconds, pedal };
    voices.push(voice);
    const dose = level * (2.25 + 0.85 * Math.min(seconds + pedal, 1.6));
    stored[note % 12] += dose;
    attack[note % 12] += dose;
    return voice;
  }
  function releaseKeys(time: number) {
    for (const key of voices) {
      key.held = Math.min(key.held, Math.max(0, time - key.start) / 1000);
      key.pedal = 0;
    }
  }
  function lit() {
    return stored.some((value) => value > 0);
  }
  // The projected image is a sum of stationary exposures. Read each one
  // from its actual onset, so a dropped frame cannot change the result.
  function updateGlass(time: number) {
    advance(time);
    touch.fill(0);
    for (const { note, start, level, held, pedal } of voices) {
      const age = Math.max(0, (time - start) / 1000);
      const release = Math.max(0, age - held);
      // Round off the front edge, letting even a short note bloom after
      // the key lifts. Pedal slows its decay without changing its shape.
      const down = (1 - Math.exp(-age / 0.53)) ** 2;
      const tail = Math.exp(-Math.min(release, pedal) / 2.6 - Math.max(0, release - pedal) / 1.03);
      touch[note % 12] += down * tail * (level / 0.36) ** 1.65;
    }
    for (let pc = 0; pc < 12; pc++) {
      const old = Math.max(0, stored[pc] - attack[pc]);
      // Leave a deep wash of colour after the bright reflection fades.
      const direct = (2.1 * touch[pc]) / (1 + touch[pc]);
      const intensity = direct + (0.85 * old) / (7 + old);
      const { r, g, b } = spectra[pc];
      glass[4 * pc] = r * intensity;
      glass[4 * pc + 1] = g * intensity;
      glass[4 * pc + 2] = b * intensity;
      glass[4 * pc + 3] = direct;
    }
    return glass;
  }
  const energy = new Float32Array(12);
  function update(
    notes: number[],
    powers: number[],
    levels: Float32Array,
    dt: number,
    still: boolean,
    time: number,
  ) {
    advance(time);
    const f = still || !bands[0].nm ? 1 : 1 - Math.exp(-dt / 0.62);
    for (let pc = 0; pc < 12; pc++) {
      const slot = notes.findIndex((n) => n % 12 === pc);
      const power = slot < 0 ? 0.6 : powers[slot];
      energy[pc] += (power - energy[pc]) * f;
      const { r, g, b } = spectra[pc];
      // A smooth onset followed by a long fade. Compress only on display,
      // never when adding a note. Changing chords cannot zero this history.
      const exposure = stored[pc] - attack[pc];
      const residual = (3.6 * exposure) / (7 + exposure);
      const intensity = energy[pc] * levels[pc] + residual;
      lamps[pc * 4] = r * intensity;
      lamps[pc * 4 + 1] = g * intensity;
      lamps[pc * 4 + 2] = b * intensity;
      lamps[pc * 4 + 3] = intensity > 0 ? residual / intensity : 0;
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
  return { bands, lamps, updateGlass, update, expose, releaseKeys, lit };
}
