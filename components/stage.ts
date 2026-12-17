import { colors, harmony } from './fugue';

const tau = 2 * Math.PI;
const samples = 216;
// Index by pitch, low to high. Walking the circle traces 6 4 2 0 1 3 5 7 8,
// so a full rotation never jumps from the top octave to the bottom.
const positions = [3, 4, 2, 5, 1, 6, 0, 7, 8];
const sin = Math.sin,
  cos = Math.cos;
const tones = ['#7fffd0', '#94c9ff', '#ffc597'];
export type Strike = { start: number; until: number; part: number };

// Each strand carries one pitch class. Its three nodes are an octave apart.
export function createStage(
  canvas: HTMLCanvasElement,
  progress: { current: number },
  measure: { current: number },
  strikes: Map<number, Strike>,
  pluck: (slot: number) => void,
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
  const dust = Array.from({ length: 540 }, (_, i) => ({
    angle: i * 2.399963,
    r: 0.25 + 0.97 * Math.sqrt(((i * 71) % 541) / 541),
    size: 0.32 + 0.8 * (0.5 + 0.5 * sin(i * 7)),
  }));
  const line = Array.from({ length: samples }, () => ({ x: 0, y: 0, u: 0, v: 0 }));
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, (width * dpr) / 2, (height * dpr) / 2);
    scale = Math.min(width * 0.424, height * 0.422);
    dirty = true;
  }
  function dot(x: number, y: number, r: number) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
  }
  function glow(x: number, y: number, size: number, color: string, strength: number) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, size);
    grad.addColorStop(0, color);
    grad.addColorStop(0.25, color + '52');
    grad.addColorStop(1, color + '00');
    ctx.globalAlpha = strength;
    ctx.fillStyle = grad;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }

  function draw(time: number) {
    raf = requestAnimationFrame(draw);
    const p = progress.current;
    if (!dirty && p === last && (time - previous < 30 || (reduce.matches && !strikes.size && !hadStrikes)))
      return;
    last = p;
    hadStrikes = !!strikes.size;
    previous = time;
    dirty = false;
    ctx.clearRect(-width / 2, -height / 2, width, height);
    const phase = reduce.matches ? 0 : time * 0.00025;
    const chord = harmony(measure.current);
    const pulse = nodes.map(() => 0);
    const hand = nodes.map(() => false);
    const ink = nodes.map(() => '');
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
      if (energy > pulse[i]) {
        pulse[i] = energy * (0.44 + 0.56 * Math.exp(-(time - start) / 330));
        ink[i] = colors[part] ?? '#ffffff';
      }
    });
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#a5ffe1';
    for (const d of dust) {
      ctx.globalAlpha = 0.15 + 0.23 * (1 + sin(d.angle * 30 + phase * 3));
      const a = d.angle + phase * 0.034 + p * 0.28;
      const radius = scale * d.r;
      ctx.fillRect(radius * cos(a), radius * sin(a), d.size, d.size);
    }
    // Scroll bends the orbit from a three-lobed knot to tilted rings, a
    // figure eight, a rosette and a folded wave. Project depth onto the page.
    const index = Math.min(3, Math.floor(p));
    const fraction = (1 - cos(Math.PI * (p - index))) / 2;
    const mix = (a: number[]) => a[index] + (a[index + 1] - a[index]) * fraction;
    const tilt = mix([0.33, 1.01, 0.25, 0.57, 0.72]) + 0.08 * sin(phase);
    const angle = mix([-0.3, 0.83, -0.28, 0.25, -0.75]) + 0.09 * cos(phase);
    const braid = mix([1, 0.46, 0.24, 1, 0.6]);
    const fold = mix([0, 0, 1, 0, 0]);
    const petals = mix([0, 0, 0, 1, 0]);
    const waves = mix([0, 0, 0, 0, 1]);
    const spin = 0.24 * sin(phase * 0.5) + p * 0.65;
    for (let k = 0; k < 3; k++) {
      const color = tones[k];
      const shift = (k * tau) / 3;
      const strength = Math.max(pulse[k], pulse[k + 3], pulse[k + 6]);
      const active = hover >= 0 && hover % 3 === k;
      for (let j = 0; j < samples; j++) {
        const t = (tau * j) / samples;
        const a = t + spin;
        const q = 3 * t - shift + phase * 0.5;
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
        const w = (0.135 + 0.043 * sin(4 * t + phase)) * (0.9 + strength * 0.36);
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
            ripple += 0.065 * cos(11 * wave) * Math.exp(-wave * wave * 3 - age * 1.7);
          }
        v.x = scale * ripple * cos(b) + scale * depth * (x * cos(angle) - y * sin(angle));
        v.y = scale * ripple * sin(b) + scale * depth * (y * cos(angle) + x * sin(angle));
        v.u = scale * w * cos(b) * sin(q + 0.95);
        v.v = scale * w * sin(b) * cos(q + 0.28);
      }
      ctx.strokeStyle = color;
      ctx.lineJoin = 'round';
      for (let strand = -20; strand <= 20; strand++) {
        const f = strand / 20;
        ctx.beginPath();
        for (const v of line) ctx.lineTo(v.x + v.u * f, v.y + v.v * f);
        ctx.closePath();
        ctx.lineWidth = strand === 0 ? 1.1 : 0.65;
        ctx.globalAlpha = Math.min(
          1,
          (strand === 0 ? 0.73 : 0.18 + 0.11 * (1 - f * f)) * (1 + strength * 0.45 + (active ? 0.28 : 0)),
        );
        ctx.stroke();
      }
      ctx.fillStyle = color;
      for (let i = 0; i < samples; i++) {
        const v = line[(i * 71 + Math.floor(phase * 13)) % samples];
        const f = sin(i * 3.8 + phase) * 1.53;
        ctx.globalAlpha = 0.42 + 0.34 * sin(i * 123 + phase * 3);
        ctx.fillRect(v.x + v.u * f, v.y + v.v * f, 1.25, 1.25);
      }
      for (let j = 0; j < 3; j++) {
        const slot = j * 3 + k;
        const v = line[(positions[slot] * samples) / 9];
        nodes[slot].x = v.x;
        nodes[slot].y = v.y;
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      const { x, y } = nodes[i];
      const color = tones[i % 3];
      const selected = i === hover || hand[i];
      const amp = pulse[i];
      glow(x, y, 30 + amp * 62, color, 0.42 + amp * 0.35);
      ctx.globalCompositeOperation = 'source-over';
      dot(x, y, selected ? 6 : 3.6 + amp * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fafff7';
      ctx.fill();
      ctx.strokeStyle = ink[i] || color;
      dot(x, y, (selected ? 13 : 9) + amp * 9);
      ctx.globalAlpha = selected ? 1 : 0.56;
      ctx.lineWidth = 1;
      ctx.stroke();
      if (selected) {
        const pitch = chord.notes[i];
        const label = chord.labels[chord.pcs.indexOf(pitch % 12)] + (Math.floor(pitch / 12) - 1);
        ctx.font = '500 13px monospace';
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#080a0b';
        ctx.lineWidth = 4;
        ctx.strokeText(label, x, y - 26);
        ctx.fillText(label, x, y - 26);
      }
      ctx.globalCompositeOperation = 'lighter';
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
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
