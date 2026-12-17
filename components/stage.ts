import { harmony, subjects } from './fugue';
import { createLight, frequency, wavelength } from './light';

const tau = 2 * Math.PI;
const samples = 216;
// Index by pitch, low to high. Walking the circle traces 6 4 2 0 1 3 5 7 8,
// so a full rotation never jumps from the top octave to the bottom.
const positions = [3, 4, 2, 5, 1, 6, 0, 7, 8];
const sin = Math.sin,
  cos = Math.cos;
const masks = ['#f00', '#0f0', '#00f'];
export type Strike = { start: number; until: number; part: number };

// Each strand carries one pitch class. Its three nodes are an octave apart.
export function createStage(
  canvas: HTMLCanvasElement,
  progress: { current: number },
  measure: { current: number },
  strikes: Map<number, Strike>,
  pluck: (slot: number) => void,
  readSpectrum: () => Float32Array | undefined,
) {
  const ctx = canvas.getContext('2d')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0,
    height = 0,
    scale = 0,
    last = -1,
    previous = -1,
    raf = 0,
    dirty = true,
    hadStrikes = false;
  let hover = -1;
  const nodes = Array.from({ length: 9 }, () => ({ x: 0, y: 0 }));
  const fingers = new Map<number, { slot: number; when: number; x: number; y: number; pending: boolean }>();
  const field = document.createElement('canvas');
  const mask = field.getContext('2d', { willReadFrequently: true })!;
  const spectrum = createLight();
  const resonance = [0, 0, 0];
  const phases = [0, 0, 0];
  let clock = 0,
    scene = 0,
    minor = 0;
  const line = Array.from({ length: samples }, () => ({ x: 0, y: 0, u: 0, v: 0 }));
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, (width * dpr) / 2, (height * dpr) / 2);
    scale = Math.min(width * 0.424, height * 0.422);
    // Cap pixel work on retina screens. The labels stay at native resolution.
    field.width = field.height = Math.max(1, Math.min(860, Math.round(2.36 * scale * dpr)));
    const resolution = field.width / (2.36 * scale || 1);
    mask.setTransform(resolution, 0, 0, resolution, field.width / 2, field.height / 2);
    dirty = true;
  }
  function dot(x: number, y: number, r: number) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
  }
  function draw(time: number) {
    raf = requestAnimationFrame(draw);
    const p = progress.current;
    if (!dirty && p === last && (time - previous < 30 || (reduce.matches && !strikes.size && !hadStrikes)))
      return;
    const dt = previous < 0 ? 0 : Math.max(0, Math.min(0.1, (time - previous) / 1000));
    if (!reduce.matches) clock += dt * (fingers.size ? 0.14 : hover >= 0 ? 0.48 : 1);
    last = p;
    hadStrikes = !!strikes.size;
    previous = time;
    dirty = false;
    ctx.clearRect(-width / 2, -height / 2, width, height);
    const phase = clock * 0.31;
    const chord = harmony(measure.current);
    const pulse = nodes.map(() => 0);
    const hand = nodes.map(() => false);
    const bar = 1 + Math.floor(measure.current / 8);
    const subject = subjects.find(([first]) => bar >= first && bar < first + 4);
    const lead = bar === 47 && measure.current % 8 < 4 ? 1 : subject?.[1];
    const energyByBand = [0, 0, 0];
    const plucked = nodes.map(() => -1);
    strikes.forEach(({ start, until, part }, pitch) => {
      if (time > until + 430) {
        strikes.delete(pitch);
        dirty = true;
        return;
      }
      const i = chord.notes.indexOf(45 + ((pitch - 45 + 36) % 36));
      if (i < 0) return;
      const energy = Math.min(1, (until + 430 - time) / 490);
      if (part === 3) {
        hand[i] = true;
        plucked[i] = (time - start) / 1000;
      }
      const emphasis = part === 3 ? 1.25 : part === lead ? 1 : 0.58;
      energyByBand[i % 3] += emphasis * energy;
      if (energy > pulse[i]) {
        pulse[i] = energy * (0.44 + 0.56 * Math.exp(-(time - start) / 330));
      }
    });
    for (let k = 0; k < 3; k++) {
      const energy = Math.min(1.5, energyByBand[k]);
      resonance[k] += (energy - resonance[k]) * (1 - Math.exp(-dt / (energy > resonance[k] ? 0.14 : 1.15)));
      if (!reduce.matches) phases[k] += (dt * 0.56 * frequency(chord.notes[k])) / 146.83;
    }
    const audio = readSpectrum();
    spectrum.update(
      chord.notes,
      resonance.map((r, i) => {
        const power = audio?.[chord.notes[i] % 12] ?? 0;
        // Compress the measured range for the display. The quiet drawing
        // stays visible before audio is enabled and between phrases.
        return 0.65 + 0.12 * r + Math.log1p(34000 * power) * 0.27;
      }),
      dt,
    );
    mask.globalCompositeOperation = 'copy';
    mask.fillStyle = '#000';
    mask.fillRect(-scale * 1.2, -scale * 1.2, scale * 2.4, scale * 2.4);
    mask.globalCompositeOperation = 'lighter';
    // A slow autonomous cycle continues underneath the visitor's scroll.
    // Use the shortest arc so a quick navigation gesture never snaps the form.
    const target = p + clock / 10.8;
    const delta = target - scene;
    scene += reduce.matches ? delta : (delta - 5 * Math.round(delta / 5)) * (1 - Math.exp(-dt / 0.44));
    minor += (Number(chord.minor) - minor) * (1 - Math.exp(-dt / 0.78));
    const pose = ((scene % 5) + 5) % 5;
    const index = Math.floor(pose);
    const fraction = (1 - cos(Math.PI * (pose - index))) / 2;
    const mix = (a: number[]) => a[index] + (a[(index + 1) % 5] - a[index]) * fraction;
    const tilt = mix([0.33, 0.97, 0.39, 0.57, 0.74]) + 0.14 * sin(phase) + minor * 0.12;
    const angle = mix([-0.3, 0.83, -0.28, 0.25, -0.75]) + 0.14 * cos(phase) + 0.28 * sin(phase * 0.36);
    const braid = mix([1, 0.46, 0.24, 1, 0.6]);
    const fold = mix([0, 0, 1, 0, 0]);
    const petals = mix([0, 0, 0, 1, 0]);
    const waves = mix([0, 0, 0, 0, 1]);
    const spin = 0.31 * sin(phase * 0.5) + phase * 0.23 + (tau * scene) / 5;
    for (let k = 0; k < 3; k++) {
      const shift = (k * tau) / 3;
      const strength = resonance[k];
      const active = hover >= 0 && hover % 3 === k;
      for (let j = 0; j < samples; j++) {
        const t = (tau * j) / samples;
        const a = t + spin;
        const q = 3 * t - shift + phases[k] * 0.39;
        const z = 0.31 * sin(q) + 0.19 * cos(2 * t + shift + phase);
        const r =
          0.685 +
          braid * (0.212 * cos(q) + petals * 0.11 * sin(6 * t + shift)) +
          0.036 * sin(2 * a + phase + shift) +
          0.034 * strength;
        const x = r * cos(a) + fold * 0.18 * cos(a) * cos(shift);
        const y =
          r * ((1 - fold) * sin(a) + fold * 0.68 * sin(2 * a)) * cos(tilt) +
          z * sin(tilt) +
          waves * 0.2 * sin(4 * a + shift);
        const depth = 1 + 0.15 * z;
        const b = t + spin + angle + 0.68 * sin(2 * t + shift + phase);
        const w = (0.188 + 0.055 * sin(4 * t + phase)) * (0.92 + strength * 0.13);
        const v = line[j];
        // Let the impulse travel both ways from the plucked point.
        let ripple = 0;
        if (!reduce.matches)
          for (let slot = k; slot < 9; slot += 3) {
            const age = plucked[slot];
            if (age < 0 || age > 1.3) continue;
            const arc = Math.abs(t - (tau * positions[slot]) / 9);
            const distance = Math.min(arc, tau - arc);
            const wave = distance - age * 3.8;
            ripple += 0.035 * cos(8 * wave) * Math.exp(-wave * wave * 3 - age * 1.7);
          }
        v.x = scale * ripple * cos(b) + scale * depth * (x * cos(angle) - y * sin(angle));
        v.y = scale * ripple * sin(b) + scale * depth * (y * cos(angle) + x * sin(angle));
        v.u = scale * w * cos(b) * sin(q + 0.95);
        v.v = scale * w * sin(b) * cos(q + 0.28);
      }
      // Two paths of the same wavelength interfere across this band.
      // The path difference is in nm. Different wavelengths add as intensities.
      mask.strokeStyle = masks[k];
      mask.lineJoin = 'round';
      const count = 48;
      const nm = spectrum.bands[k].nm;
      const pathOffset = 140 * sin(phases[k]) + 52 * strength;
      for (let strand = -count; strand <= count; strand++) {
        const f = strand / count;
        const path = 1420 * f + pathOffset;
        const fringe = 0.5 + 0.5 * cos((tau * path) / nm);
        const envelope = (1 - f * f) ** 1.45;
        mask.globalAlpha = (0.036 + 0.122 * fringe) * envelope * (active ? 1.25 : 1);
        mask.lineWidth = 0.82;
        mask.beginPath();
        for (const v of line) mask.lineTo(v.x + v.u * f, v.y + v.v * f);
        mask.closePath();
        mask.stroke();
      }
      // Trace the crests at full spatial precision between the sampled paths.
      for (let order = -4; order <= 4; order++) {
        const f = (order * nm - pathOffset) / 1420;
        if (Math.abs(f) >= 1) continue;
        mask.globalAlpha = 0.31 * (1 - f * f) ** 1.5;
        mask.lineWidth = 0.72;
        mask.beginPath();
        for (const v of line) mask.lineTo(v.x + v.u * f, v.y + v.v * f);
        mask.closePath();
        mask.stroke();
      }
      for (let j = 0; j < 3; j++) {
        const slot = j * 3 + k;
        const v = line[(positions[slot] * samples) / 9];
        nodes[slot].x = v.x;
        nodes[slot].y = v.y;
      }
    }
    const pixels = mask.getImageData(0, 0, field.width, field.height);
    spectrum.expose(pixels.data);
    mask.putImageData(pixels, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(field, -1.18 * scale, -1.18 * scale, 2.36 * scale, 2.36 * scale);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < nodes.length; i++) {
      const { x, y } = nodes[i];
      const selected = i === hover || hand[i];
      const amp = pulse[i];
      dot(x, y, selected ? 4 : 2.2 + amp * 1.3);
      ctx.globalAlpha = selected ? 1 : 0.56 + amp * 0.4;
      ctx.fillStyle = '#f4f5ef';
      ctx.fill();
      if (selected || amp > 0.05) {
        dot(x, y, selected ? 9 : 6 + amp * 3);
        ctx.strokeStyle = '#f4f5ef';
        ctx.globalAlpha = selected ? 0.7 : amp * 0.45;
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
      if (i === hover) {
        const pitch = chord.notes[i];
        const label =
          chord.labels[chord.pcs.indexOf(pitch % 12)] +
          (Math.floor(pitch / 12) - 1) +
          '  ' +
          Math.round(frequency(pitch)) +
          ' Hz · ' +
          Math.round(wavelength(pitch)) +
          ' nm';
        ctx.font = '12px monospace';
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#080a0b';
        ctx.lineWidth = 4;
        const mx = Math.min(width / 2 - 85, Math.max(-width / 2 + 85, x));
        const my = y < 24 - height / 2 ? y + 26 : y - 19;
        ctx.strokeText(label, mx, my);
        ctx.fillText(label, mx, my);
      }
    }
    ctx.globalAlpha = 1;
  }

  function nearest(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    const dx = e.clientX - box.left - width / 2,
      dy = e.clientY - box.top - height / 2;
    let best = Infinity,
      slot = 0;
    nodes.forEach(({ x, y }, i) => {
      const d = (x - dx) ** 2 + (y - dy) ** 2;
      if (d < best) {
        best = d;
        slot = i;
      }
    });
    return slot;
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    hover = nearest(e);
    dirty = true;
    const pending = e.pointerType === 'touch';
    fingers.set(e.pointerId, { slot: hover, when: e.timeStamp, x: e.clientX, y: e.clientY, pending });
    if (!pending) pluck(hover);
  }
  function move(e: PointerEvent) {
    const slot = nearest(e);
    if (hover !== slot) {
      hover = slot;
      dirty = true;
    }
    const f = fingers.get(e.pointerId);
    if (!f) return;
    // A vertical swipe belongs to the page. Only play a tap on release
    // or when the finger clearly starts moving across the strings.
    if (f.pending) {
      const dx = Math.abs(e.clientX - f.x),
        dy = Math.abs(e.clientY - f.y);
      if (dx < 7 || dx < dy) return;
      f.pending = false;
    } else if (f.slot === slot || e.timeStamp - f.when < 85) return;
    f.slot = slot;
    f.when = e.timeStamp;
    pluck(slot);
  }
  function end(e: PointerEvent) {
    const finger = fingers.get(e.pointerId);
    if (e.type === 'pointerup' && finger?.pending && Math.abs(e.clientY - finger.y) < 12)
      pluck(finger.slot);
    fingers.delete(e.pointerId);
    hover = -1;
    dirty = true;
  }
  resize();
  draw(performance.now());
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', end);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', end);
    canvas.removeEventListener('pointercancel', end);
    canvas.removeEventListener('pointerleave', end);
  };
}
