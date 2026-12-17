import { harmony } from './fugue';
import { createLight, frequency, wavelength } from './light';
import { createRibbons } from './ribbons';
import { createTriangle, pitchAngle, pointOnCircle } from './triangle';
import { gesture } from './gesture';

const tau = 2 * Math.PI,
  samples = 288;
const { sin, cos, exp } = Math;
const anchor = 0.51;
const slots = [-27, 0, 27];
export type Strike = { start: number; until: number; part: number };
type Finger = {
  fromX: number;
  fromY: number;
  slot: number;
  when: number;
  x: number;
  y: number;
  pending: boolean;
};
type Trail = { x: number; y: number; time: number; id: number };
const approach = (x: number, target: number, dt: number, seconds: number) =>
  x + (target - x) * (1 - exp(-dt / seconds));

export function createStage(
  surface: HTMLCanvasElement,
  canvas: HTMLCanvasElement,
  progress: { current: number },
  measure: { current: number },
  strikes: Map<number, Strike>,
  pluck: (slot: number) => void,
  readSpectrum: () => Float32Array | undefined,
  position: () => number | undefined,
) {
  const ctx = canvas.getContext('2d')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fingers = new Map<number, Finger>();
  const trails: Trail[] = [];
  const nodes = Array.from({ length: 9 }, () => ({ x: 0, y: 0, glow: 0 }));
  const line = Array.from({ length: samples }, () => ({ x: 0, y: 0, u: 0, v: 0 }));
  const pulls = Array.from({ length: 3 }, () => ({ x: 0, y: 0, at: 0, pressure: 0 }));
  const spectrum = createLight();
  let ribbons = createRibbons(surface, samples);
  let chord = harmony(measure.current),
    step = measure.current;
  const triangle = createTriangle(chord.pcs);
  const resonance = [0, 0, 0],
    phases = [0, 0, 0],
    notes = [0, 0, 0],
    powers = [0, 0, 0];
  let w = 0,
    h = 0,
    s = 0,
    previous = -1,
    clock = 0,
    scene = progress.current,
    scroll = scene;
  let hover = -1,
    raf = 0,
    dirty = true,
    last = -1,
    hadStrikes = false,
    pace = 1,
    settle = 0;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    s = Math.min(w * 0.422, h * 0.422);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, canvas.width / 2, canvas.height / 2);
    const density = Math.min(dpr, 1250 / Math.max(w, h));
    surface.width = w * density;
    surface.height = h * density;
    dirty = true;
  }
  function restore() {
    ribbons = createRibbons(surface, samples);
    dirty = true;
  }
  function preventLoss(e: Event) {
    e.preventDefault();
  }
  function draw(time: number) {
    raf = requestAnimationFrame(draw);
    const still = reduce.matches;
    if (
      still &&
      !dirty &&
      last === progress.current &&
      step === measure.current &&
      !hadStrikes &&
      !strikes.size
    )
      return;
    const dt = previous < 0 ? 0 : Math.max(0, Math.min((time - previous) / 1000, 0.05));
    previous = time;
    last = progress.current;
    dirty = false;
    hadStrikes = !!strikes.size;
    if (step !== measure.current) {
      step = measure.current;
      const next = harmony(step);
      if (next.symbol !== chord.symbol) triangle.retune(next.pcs);
      chord = next;
    }
    triangle.update(dt, still);
    const breath = gesture(position());
    settle = approach(settle, breath.settle, dt, 0.65);
    pace = approach(pace, fingers.size ? 0.16 : hover >= 0 ? 0.52 : 1, dt, 0.48);
    if (!still) clock += dt * pace * (1 - 0.8 * settle);
    // Two stages ease a wheel impulse without driving the page itself.
    scroll = still ? last : approach(scroll, last, dt, 0.32);
    scene = still ? scroll : approach(scene, scroll, dt, 0.52);
    const phase = clock * 0.145;
    const sway = phase * 0.51 + scene * 0.87;
    const lift = still ? 0 : breath.arch * 0.052 - settle * 0.092;
    const audio = readSpectrum();
    const flashes = Array(9).fill(0);
    for (const [pitch, strike] of Array.from(strikes)) {
      if (time > strike.until + 710) {
        strikes.delete(pitch);
        continue;
      }
      const i = chord.notes.indexOf(45 + ((pitch - 9) % 36));
      if (i < 0) continue;
      const power = exp(-Math.max(0, time - strike.until) / 180);
      flashes[i] = Math.max(flashes[i], power * (strike.part === 3 ? 1 : 0.8));
    }
    for (let i = 0; i < 9; i++) {
      nodes[i].glow = approach(nodes[i].glow, flashes[i], dt, flashes[i] > 0.1 ? 0.09 : 0.29);
    }
    for (let k = 0; k < 3; k++) {
      const pc = triangle.vertices[k].pc;
      const slot = chord.notes.findIndex((n) => n % 12 === pc);
      notes[k] = chord.notes[slot];
      const energy = Math.max(nodes[slot].glow, nodes[slot + 3].glow, nodes[slot + 6].glow);
      resonance[k] = approach(resonance[k], energy, dt, 0.42);
      if (!still) phases[k] += (dt * pace * 0.238 * frequency(notes[k])) / 146.83;
      powers[k] = 0.6 + 0.1 * resonance[k] + Math.log1p(34000 * (audio?.[pc] ?? 0)) * 0.19;
    }
    spectrum.update(notes, powers, dt);
    ctx.clearRect(-w / 2, -h / 2, w, h);
    ribbons.begin(w, h, s);
    const corners = triangle.vertices.map((v) => pointOnCircle(v.position, anchor * s));
    for (let k = 0; k < 3; k++) {
      const corner = triangle.vertices[k];
      const slot = chord.notes.indexOf(notes[k]);
      const a = pitchAngle(corner.position);
      const shift = (k * tau) / 3;
      const strength = resonance[k];
      const pickup = still ? 0 : breath.pickup * (breath.pitch === corner.pc ? 0.075 : 0.031);
      const pull = pulls[k];
      const finger = Array.from(fingers.values()).find((f) => !f.pending && f.slot % 3 === slot);
      if (finger) {
        pull.at = approach(pull.at, (tau * slots[Math.floor(finger.slot / 3)]) / samples, dt, 0.086);
        const dx = finger.x - nodes[finger.slot].x,
          dy = finger.y - nodes[finger.slot].y;
        const ratio = Math.min(0.46, (s * 0.25) / Math.max(1, Math.hypot(dx, dy)));
        pull.x = approach(pull.x, dx * ratio, dt, 0.105);
        pull.y = approach(pull.y, dy * ratio, dt, 0.105);
      } else {
        pull.x *= exp(-dt / 0.32);
        pull.y *= exp(-dt / 0.32);
      }
      pull.pressure = approach(pull.pressure, finger ? 1 : 0, dt, finger ? 0.09 : 0.43);
      const bend = sin(sway + shift);
      for (let j = 0; j < samples; j++) {
        const t = (tau * j) / samples;
        const free = 1 - ((1 + cos(t)) / 2) ** 2;
        const q = 3 * t + phases[k] * 0.72;
        // The middle octave is pinned to the exact pitch-circle coordinates.
        // The rest of the ribbon breathes around that fixed point.
        const radius =
          anchor +
          0.178 * (1 - cos(3 * t)) +
          0.071 * sin(2 * t) * bend +
          free * (0.117 * cos(q) + 0.074 * sin(t + phase + shift) + lift + pickup + 0.022 * strength);
        const theta = a + t + 0.105 * sin(2 * t) * sin(phase + shift) + free * 0.21 * bend;
        const warp = free * 0.145 * sin(2 * t + shift + sway) * sin(sway * 0.87);
        const x = radius * sin(theta) + warp * cos(a),
          y = -radius * cos(theta) + warp * sin(a);
        const twist = theta + 0.64 * sin(t * 2 + phase + shift);
        const width =
          (0.115 + 0.077 * free + 0.03 * cos(3 * t + phase)) * (1 + lift + 2 * pickup + strength * 0.1);
        const v = line[j];
        v.x = s * x;
        v.y = s * y;
        for (let octave = 0; octave < 3; octave++) {
          if (j !== (slots[octave] + samples) % samples) continue;
          const node = nodes[slot + 3 * octave];
          node.x = v.x;
          node.y = v.y;
        }
        if (!still) {
          const weight = exp(-8 * (1 - cos(t - pull.at)));
          v.x += weight * pull.x;
          v.y += weight * pull.y;
        }
        v.u = s * width * sin(twist) * sin(q + 0.74 + shift);
        v.v = -s * width * cos(twist) * cos(q + 0.21 + shift);
      }
      ribbons.draw(
        line,
        spectrum.bands[k],
        k,
        105 * sin(phases[k]) + 36 * strength + 78 * pull.pressure,
        1 + 0.23 * pull.pressure,
      );
    }
    ribbons.finish(spectrum.bands);
    // The fine structure stays readable through the optical interference.
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = 'rgba(217,241,231,.12)';
    ctx.beginPath();
    ctx.arc(0, 0, s * anchor, 0, tau);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const v = pointOnCircle(i, s * anchor);
      dot(v.x, v.y, 1.2, '#c8e3db66');
    }
    ctx.beginPath();
    for (const v of corners) ctx.lineTo(v.x, v.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(189,235,217,.021)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(213,242,230,.45)';
    ctx.stroke();
    drawTrails(time, dt);
    for (let i = 0; i < nodes.length; i++) {
      const { x, y, glow } = nodes[i];
      const middle = i >= 3 && i < 6,
        selected = i === hover;
      const playing = middle ? Math.max(glow, nodes[i - 3].glow, nodes[i + 3].glow) : glow;
      ctx.globalAlpha = selected ? 1 : (middle ? 0.75 : 0.41) + playing * 0.23;
      dot(x, y, (middle ? 3.25 : 2) + playing * 0.95, '#e5f6ef');
      if (selected || playing > 0.02) {
        ctx.strokeStyle = '#d7efe8';
        ctx.globalAlpha = selected ? 0.63 : playing * 0.47;
        ctx.beginPath();
        ctx.arc(x, y, (selected ? 9 : 6) + playing * 2, 0, tau);
        ctx.stroke();
      }
      if (selected && !fingers.size) {
        const pitch = chord.notes[i];
        const label =
          chord.labels[chord.pcs.indexOf(pitch % 12)] +
          (Math.floor(pitch / 12) - 1) +
          '  ' +
          Math.round(frequency(pitch)) +
          ' Hz · ' +
          Math.round(wavelength(pitch)) +
          ' nm';
        const mx = Math.min(w / 2 - 85, Math.max(-w / 2 + 85, x)),
          my = y < 24 - h / 2 ? y + 26 : y - 19;
        ctx.font = '12px monospace';
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#080a0b';
        ctx.strokeText(label, mx, my);
        ctx.fillText(label, mx, my);
        ctx.lineWidth = 0.85;
      }
    }
    ctx.globalAlpha = 1;
  }
  function dot(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  function drawTrails(time: number, dt: number) {
    while (trails.length && time - trails[0].time > 960) trails.shift();
    if (!reduce.matches)
      for (let i = 1; i < trails.length; i++) {
        const p = trails[i - 1],
          q = trails[i];
        if (p.id !== q.id || q.time - p.time > 140) continue;
        const age = Math.max(0, (time - q.time) / 960);
        const angle = Math.atan2(q.y - p.y, q.x - p.x);
        // Two afterimages peel away from a drawn stroke, fading with the release.
        for (let j = -1; j <= 1; j++) {
          const offset = j * age * (1 - age) * 29;
          const dx = -sin(angle) * offset,
            dy = cos(angle) * offset;
          ctx.lineWidth = j === 0 ? 1.2 : 0.78;
          ctx.strokeStyle = '#d4eee8';
          ctx.lineCap = 'round';
          ctx.globalAlpha = (j === 0 ? 0.59 : 0.31) * (1 - age) ** 2;
          ctx.beginPath();
          ctx.moveTo(p.x + dx, p.y + dy);
          ctx.lineTo(q.x + dx, q.y + dy);
          ctx.stroke();
        }
      }
    for (const finger of Array.from(fingers.values())) {
      if (finger.pending) continue;
      const { x, y } = finger,
        node = nodes[finger.slot];
      ctx.globalAlpha = 0.68;
      ctx.strokeStyle = '#d7f6ea';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      finger.fromX = approach(finger.fromX, node.x, dt, 0.082);
      finger.fromY = approach(finger.fromY, node.y, dt, 0.082);
      ctx.moveTo(finger.fromX, finger.fromY);
      ctx.quadraticCurveTo(x, finger.fromY, x, y);
      ctx.stroke();
      dot(x, y, 3, '#fff');
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 0.85;
  }
  function locate(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left - w / 2,
      y = e.clientY - box.top - h / 2;
    let best = Infinity,
      slot = 0;
    nodes.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < best) {
        best = d;
        slot = i;
      }
    });
    return { slot, x, y };
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = locate(e);
    hover = pt.slot;
    dirty = true;
    const pending = e.pointerType === 'touch';
    fingers.set(e.pointerId, { ...pt, fromX: pt.x, fromY: pt.y, when: e.timeStamp, pending });
    if (!pending) pluck(pt.slot);
  }
  function move(e: PointerEvent) {
    const pt = locate(e);
    if (hover !== pt.slot) {
      hover = pt.slot;
      dirty = true;
    }
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const pending = f.pending;
    if (pending) {
      const dx = Math.abs(pt.x - f.x),
        dy = Math.abs(pt.y - f.y);
      if (dx < 7 || dx < dy) return;
      f.pending = false;
    }
    if (!reduce.matches) {
      if (trails.length === 0 || trails[trails.length - 1].id !== e.pointerId)
        trails.push({ x: f.x, y: f.y, time: e.timeStamp, id: e.pointerId });
      trails.push({ ...pt, time: e.timeStamp, id: e.pointerId });
      if (trails.length > 144) trails.splice(0, trails.length - 144);
    }
    f.x = pt.x;
    f.y = pt.y;
    dirty = true;
    if (!pending && (f.slot === pt.slot || e.timeStamp - f.when < 85)) return;
    f.slot = pt.slot;
    f.when = e.timeStamp;
    pluck(pt.slot);
  }
  function end(e: PointerEvent) {
    const finger = fingers.get(e.pointerId);
    if (e.type === 'pointerup' && finger?.pending && Math.abs(locate(e).y - finger.y) < 12)
      pluck(finger.slot);
    fingers.delete(e.pointerId);
    hover = -1;
    dirty = true;
  }
  resize();
  draw(performance.now());
  window.addEventListener('resize', resize);
  surface.addEventListener('webglcontextlost', preventLoss);
  surface.addEventListener('webglcontextrestored', restore);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', end);
  return () => {
    cancelAnimationFrame(raf);
    ribbons.dispose();
    window.removeEventListener('resize', resize);
    surface.removeEventListener('webglcontextlost', preventLoss);
    surface.removeEventListener('webglcontextrestored', restore);
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', end);
    canvas.removeEventListener('pointercancel', end);
    canvas.removeEventListener('pointerleave', end);
  };
}
