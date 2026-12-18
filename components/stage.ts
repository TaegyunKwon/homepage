import type { createMemory } from './memory';
import type { KeyGate } from './piano';
import { harmony } from './fugue';
import { opening, returns, staffSlot } from './staff';
import { type createLight, frequency, wavelength } from './light';
import { createRibbons } from './ribbons';
import { createRose } from './rose';
import { createGlass } from './glass';
import { anchor, circle, createTriangle } from './triangle';
import { createDust } from './dust';
import { gesture } from './gesture';

const tau = 2 * Math.PI,
  samples = 288;
const { sin, cos, exp } = Math;
const slots = [-27, 0, 27];
const octaveRadii = [0.48, 1, 1.95];
export type Strike = { start: number; until: number; part: number };
type Finger = {
  fromX: number;
  fromY: number;
  slot: number;
  when: number;
  x: number;
  y: number;
  pending: boolean;
  timer?: number;
  gate?: KeyGate;
  born: number;
};
const approach = (x: number, target: number, dt: number, seconds: number) =>
  x + (target - x) * (1 - exp(-dt / seconds));

export function createStage(
  surface: HTMLCanvasElement,
  canvas: HTMLCanvasElement,
  pitchLabel: HTMLDivElement,
  measure: { current: number },
  spectrum: ReturnType<typeof createLight>,
  memory: ReturnType<typeof createMemory>,
  strikes: Map<number, Strike>,
  pluck: (slot: number, target?: number, gate?: KeyGate) => void,
  readSpectrum: () => Float32Array | undefined,
  position: () => number | undefined,
) {
  const ctx = canvas.getContext('2d')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fingers = new Map<number, Finger>();
  const releases: {
    x: number;
    y: number;
    slot: number;
    at: number;
    mass: number;
    ax: number;
    ay: number;
  }[] = [];
  function lift(f: Finger) {
    window.clearTimeout(f.timer);
    if (!f.gate) return;
    f.gate.up = true;
    f.gate.damp?.();
    f.gate = undefined;
  }
  function sound(f: Finger) {
    lift(f);
    if (remembering) f.gate = { up: false };
    pluck(f.slot, undefined, f.gate);
  }
  const dust = createDust(ctx);
  const motif = opening.map((n) => ({ ...n, x: 0, y: 0, slot: 0 }));
  let bead = -1;
  const nodes = Array.from({ length: 9 }, () => ({ x: 0, y: 0, glow: 0 }));
  const line = Array.from({ length: samples }, () => ({ x: 0, y: 0, u: 0, v: 0 }));
  const pulls = Array.from({ length: 3 }, () => ({
    x: 0,
    y: 0,
    at: 0,
    pressure: 0,
    tipX: 0,
    tipY: 0,
  }));
  const study = new URLSearchParams(location.search).get('light');
  const glassMode = study === 'glass';
  const roseMode = study === 'rose';
  const remembering = !roseMode && !glassMode && study !== 'particles';
  let glass = glassMode ? createGlass(surface) : null;
  let rose = roseMode ? createRose(surface) : null;
  let particles = glassMode || roseMode ? null : createRibbons(surface, samples);
  if (glassMode) {
    surface.dataset.glass = 'true';
    canvas.setAttribute(
      'aria-label',
      'Play along with the fugue. Drag through the light or use keys 1 to 9.',
    );
  } else surface.dataset.particles = roseMode ? 'rose' : remembering ? 'memory' : 'true';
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
    arch = 0;
  let hover = -1,
    raf = 0,
    dirty = true,
    hadStrikes = false,
    settle = 0;
  let canvasTop = 0;
  let span = 0,
    center = 0;
  const stage = canvas.parentElement!;
  let previousLayout: { x: number; y: number; radius: number; reading: boolean } | undefined;
  let moveStage: Animation | undefined;
  function resize() {
    canvasTop = canvas.offsetTop;
    span = canvas.clientWidth;
    w = surface.clientWidth;
    center = surface.offsetLeft + w / 2;
    h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    s = Math.min(w * 0.392, h * 0.376);
    if (glassMode) s = Math.max(s, w * 0.2);
    if (!w || !span || !h) return;
    const x = stage.offsetLeft + center;
    const y = stage.offsetTop + canvas.offsetTop + h / 2;
    const reading = stage.dataset.reading === 'true';
    const prev = previousLayout;
    if (prev && prev.reading !== reading) {
      moveStage?.cancel();
      hover = bead = -1;
      dust.clear();
      releases.length = 0;
      if (!glassMode && !reduce.matches) {
        stage.style.transformOrigin = `${center}px ${canvas.offsetTop + h / 2}px`;
        moveStage = stage.animate(
          [
            { transform: `translate(${prev.x - x}px,${prev.y - y}px) scale(${prev.radius / s})` },
            { transform: 'none' },
          ],
          { duration: 900, easing: 'cubic-bezier(.24,.62,.19,1)' },
        );
      }
    }
    previousLayout = { x, y, radius: s, reading };
    canvas.width = span * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, center * dpr, canvas.height / 2);
    const density = Math.min(dpr, 1250 / Math.max(w, h));
    surface.width = w * density;
    surface.height = h * density;
    dirty = true;
  }
  function restore() {
    if (glassMode) glass = createGlass(surface);
    else if (roseMode) rose = createRose(surface);
    else particles = createRibbons(surface, samples);
    dirty = true;
  }
  function preventLoss(e: Event) {
    e.preventDefault();
  }
  function draw(time: number) {
    raf = requestAnimationFrame(draw);
    const still = reduce.matches;
    if ((glass || still) && !dirty && step === measure.current && !hadStrikes && !strikes.size) {
      // Only refresh the slowly fading light when the geometry is still.
      if (!spectrum.lit() || (still && time - previous < 125)) return;
    }
    const dt = previous < 0 ? 0 : Math.max(0, Math.min((time - previous) / 1000, 0.05));
    previous = time;
    dirty = false;
    hadStrikes = !!strikes.size;
    if (glass) {
      step = measure.current;
      strikes.clear();
      if (s) glass.draw(w, h, s, spectrum.updateGlass(time));
      return;
    }
    if (step !== measure.current) {
      step = measure.current;
      const next = harmony(step);
      if (next.symbol !== chord.symbol) triangle.retune(next.pcs);
      chord = next;
    }
    triangle.update(dt, still);
    const playhead = position();
    const breath = gesture(playhead);
    settle = approach(settle, breath.settle, dt, 0.65);
    // Every fold and gradient shares the same slow breath. Page navigation
    // and pointer motion never accelerate the field or change its bearing.
    if (!still) clock += dt;
    arch = approach(arch, breath.arch, dt, 0.48);
    const phase = roseMode ? 0 : clock * (remembering ? 0.083 : 0.135);
    const sway = 0.5 * sin(phase * 0.83);
    const lift = still ? 0 : arch * 0.034 - settle * 0.046;
    const bloom = 1 + 0.082 * sin(phase * 2) + lift + 0.028 * breath.pickup;
    const audio = rose ? undefined : readSpectrum();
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
    if (!rose) {
      for (let k = 0; k < 3; k++) {
        const pc = triangle.vertices[k].pc;
        const slot = chord.notes.findIndex((n) => n % 12 === pc);
        notes[k] = chord.notes[slot];
        const energy = Math.max(nodes[slot].glow, nodes[slot + 3].glow, nodes[slot + 6].glow);
        resonance[k] = approach(resonance[k], energy, dt, 0.42);
        phases[k] = phase + 0.28 * sin(phase + (k * tau) / 3);
        powers[k] = 0.6 + 0.1 * resonance[k] + Math.log1p(34000 * (audio?.[pc] ?? 0)) * 0.19;
      }
      spectrum.update(notes, powers, triangle.levels, dt, still, time);
    }
    ctx.clearRect(-center, -h / 2, span, h);
    if (remembering) {
      memory.field(spectrum.updateGlass(time), triangle.levels, dt);
      memory.draw(ctx, s, time, still);
    }
    drawSubject(phase, still ? undefined : playhead);
    if (rose) {
      // One playable point per octave, all on the same pitch radius.
      nodes.forEach((node, i) => {
        const point = circle[chord.notes[i] % 12];
        const radius = s * octaveRadii[Math.floor(i / 3)];
        node.x = point.x * radius;
        node.y = point.y * radius;
      });
      const exposure = 1 + 0.075 * sin(clock * 0.31) + 0.12 * arch - 0.18 * settle;
      if (s) rose.draw(w, h, s, spectrum.updateGlass(time), still ? 1 : exposure);
    } else {
      const ribbons = particles!;
      ribbons.begin(w, h, s);
      for (let k = 0; k < 3; k++) {
        const corner = triangle.vertices[k];
        const slot = chord.notes.indexOf(notes[k]);
        const a = corner.bearing;
        const shift = (k * tau) / 3;
        const strength = resonance[k];
        const pickup = still ? 0 : breath.pickup * (breath.pitch === corner.pc ? 0.025 : 0.012);
        const pull = pulls[k];
        const finger = Array.from(fingers.values()).find((f) => !f.pending && f.slot % 3 === slot);
        if (finger) {
          pull.tipX = finger.x;
          pull.tipY = finger.y;
          pull.at = approach(
            pull.at,
            (tau * slots[Math.floor(finger.slot / 3)]) / samples,
            dt,
            0.086,
          );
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
          const q = 3 * t + 0.57 * sin(phases[k]);
          // Sway about a resting shape, without circulating around the ring.
          const radius =
            anchor +
            0.14 * (1 - cos(2 * t)) +
            0.082 * sin(3 * t) * bend +
            free *
              (0.16 * cos(q) +
                0.122 * sin(t + 0.78 * sin(phase) + shift) +
                lift +
                pickup +
                0.025 * strength);
          const theta = a + t + 0.26 * sin(2 * t) * sin(phase + shift) + free * 0.32 * bend;
          const warp = free * 0.29 * sin(2 * t + shift + sway + 0.9);
          const x = radius * sin(theta) + warp - 0.19 * sin(t) * cos(shift + phase);
          const y = -radius * cos(theta) - 0.74 * warp + 0.14 * sin(t) * sin(shift + phase);
          const twist = theta + 0.85 * sin(t * 2 + 0.7 * sin(phase) + shift);
          const width =
            (0.22 + 0.255 * free + 0.09 * cos(3 * t + 0.58 * sin(phase))) *
            (1 + lift + 2 * pickup + strength * 0.1);
          const v = line[j];
          v.x = s * x;
          v.y = s * y;
          for (let octave = 0; octave < 3; octave++) {
            if (j !== (slots[octave] + samples) % samples) continue;
            const node = nodes[slot + 3 * octave];
            // A new note is playable immediately, even as its light fades in.
            node.x = octave === 1 ? circle[corner.pc].x * s : v.x;
            node.y = octave === 1 ? circle[corner.pc].y * s : v.y;
          }
          if (!still) {
            const weight = exp(-8 * (1 - cos(t - pull.at)));
            v.x += weight * pull.x;
            v.y += weight * pull.y;
          }
          v.u = s * width * sin(twist) * sin(q + 0.74 + shift);
          v.v = -s * width * cos(twist) * cos(q + 0.21 + shift);
          if (remembering && !still) {
            memory.attract(v, s);
            if (pull.pressure > 0.001 && s > 0) {
              const dx = pull.tipX - v.x,
                dy = pull.tipY - v.y;
              const q = Math.max(0, 1 - (dx * dx + dy * dy) / (0.31 * s * s));
              const weight = q * q * 0.68 * pull.pressure;
              v.x += weight * dx;
              v.y += weight * dy;
              v.u *= 1 - weight;
              v.v *= 1 - weight;
            }
          }
        }
        ribbons.draw(
          line,
          spectrum.bands[k],
          k,
          105 * sin(phases[k]) + 36 * strength + 78 * pull.pressure,
          1 + 0.23 * pull.pressure,
          phase,
        );
      }
      ribbons.finish(spectrum.bands, spectrum.lamps, still ? 1 : bloom);
    }
    // The fine structure stays readable through the optical interference.
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = roseMode ? 'rgba(195,213,241,.085)' : 'rgba(217,241,231,.12)';
    ctx.beginPath();
    ctx.arc(0, 0, s * anchor, 0, tau);
    ctx.stroke();
    for (const { pcs, level } of triangle.layers) {
      ctx.globalAlpha = level * (roseMode ? 0.58 : remembering ? 0.68 : 1);
      ctx.beginPath();
      for (const pc of pcs) ctx.lineTo(circle[pc].x * s, circle[pc].y * s);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(244,234,215,.37)';
      ctx.stroke();
    }
    for (let pc = 0; pc < 12; pc++) {
      const { x, y } = circle[pc];
      const level = triangle.levels[pc];
      ctx.globalAlpha = 0.34 + 0.48 * level;
      dot(x * s, y * s, roseMode ? 0.8 + level * 1.5 : 1.15 + level * 2.1, '#fff5dc');
    }
    ctx.globalAlpha = 1;
    drawTrails(time, dt);
    for (let i = 0; i < nodes.length; i++) {
      const { x, y, glow } = nodes[i];
      const middle = i >= 3 && i < 6,
        selected = i === hover;
      const playing = middle ? Math.max(glow, nodes[i - 3].glow, nodes[i + 3].glow) : glow;
      const visibility = middle ? triangle.levels[chord.notes[i] % 12] : 1;
      ctx.globalAlpha = selected ? 1 : visibility * ((middle ? 0.48 : 0.41) + playing * 0.23);
      if (middle || selected || playing > 0.05) {
        const radius = 14 + 16 * playing;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, '#fff7df73');
        glow.addColorStop(0.25, '#fff6dc22');
        glow.addColorStop(1, '#fff6dc00');
        ctx.fillStyle = glow;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      dot(x, y, (roseMode ? (middle ? 2.1 : 1.3) : middle ? 3.25 : 2) + playing * 0.95, '#fff9e9');
      if (selected || (!roseMode && playing > 0.02)) {
        ctx.strokeStyle = '#d7efe8';
        ctx.globalAlpha = selected ? 0.63 : visibility * playing * 0.47;
        ctx.beginPath();
        ctx.arc(x, y, (selected ? 9 : 6) + playing * 2, 0, tau);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    showPitch(!fingers.size && bead === -1 ? hover : -1);
  }

  // Keep type at screen resolution even on a downsampled particle surface.
  const letter = pitchLabel.querySelector('em')!;
  const octave = pitchLabel.querySelector('small')!;
  const [hz, nm] = Array.from(pitchLabel.querySelectorAll(':scope > div > span'));
  const narrow = window.matchMedia('(max-width: 1023px)');
  let displayed = -1;
  function showPitch(slot: number) {
    if (slot < 0) {
      if (displayed !== -1) delete pitchLabel.dataset.visible;
      displayed = -1;
      return;
    }
    const pitch = chord.notes[slot];
    if (displayed !== pitch) {
      letter.textContent = chord.labels[chord.pcs.indexOf(pitch % 12)];
      octave.textContent = String(Math.floor(pitch / 12) - 1);
      hz.textContent = frequency(pitch).toFixed(1);
      nm.textContent = String(Math.round(wavelength(pitch)));
      pitchLabel.dataset.visible = 'true';
      displayed = pitch;
    }
    const node = nodes[slot];
    // In the short reading strip, the left margin is clear of the triad.
    const strip = narrow.matches && stage.dataset.reading === 'true';
    const x = Math.min(span - 75, Math.max(75, strip ? span * 0.23 : center + node.x));
    const y = h / 2 + node.y;
    const top = strip ? h / 2 - 26 : Math.max(5, Math.min(h - 58, y < 86 ? y + 26 : y - 78));
    pitchLabel.style.transform = `translate3d(${Math.round(x)}px,${Math.round(canvasTop + top)}px,0) translateX(-50%)`;
  }
  // The first four bars unroll on a staff. The A, C♯ and E are separated
  // by two diatonic steps each. The paper flexes slowly about the tonic.
  function drawSubject(phase: number, playhead?: number) {
    const portrait = w > span;
    const origin = portrait ? 0.025 : 0.043;
    const length = portrait ? 0.96 : 0.44;
    const bend = sin(phase * 0.8);
    const space = Math.min(s * 0.028, (span * length) / 55);
    const y = (u: number, line: number) => {
      const t = (u - 0.56) * Math.PI;
      const arc =
        0.315 * cos(Math.PI * (u - 0.15)) - 0.074 * sin(t * 2.3) + 0.014 * bend * sin(t * 3);
      const gap = space * (1.1 - 0.74 * cos(t * 3 + 0.22 * bend));
      return h * (portrait ? 0.82 * arc : arc) + line * gap;
    };
    ctx.strokeStyle = '#dbc49f';
    ctx.lineWidth = 0.7;
    dust.staff(span, center, phase, y);
    const entry =
      playhead == null
        ? undefined
        : returns.find((start) => playhead >= start && playhead < start + 32);
    const beat = entry == null ? -1 : playhead! - entry;
    motif.forEach((note, i) => {
      const u = origin + (length * note.step) / 32;
      note.slot = staffSlot(chord, note.pitch);
      note.x = u * span - center;
      note.y = y(u, note.height);
      const age = beat - note.step;
      const light =
        bead === i ? 1 : remembering ? Math.min(1, memory.staff[i]) : age < 0 ? 0 : exp(-age / 1.5);
      ctx.globalAlpha = 0.62 + 0.38 * light;
      dot(note.x, note.y, 0.9 + note.duration * 0.36 + light * 1.7, '#f4dfb3');
      if (light > 0.01) {
        ctx.globalAlpha = light * 0.66;
        ctx.beginPath();
        ctx.arc(note.x, note.y, 7 + (1 - light) * 7, 0, tau);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;
  }
  function dot(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  function drawTrails(time: number, dt: number) {
    if (!reduce.matches) dust.draw(time);
    for (const finger of Array.from(fingers.values())) {
      if (finger.pending) continue;
      const { x, y } = finger,
        node = nodes[finger.slot];
      finger.fromX = approach(finger.fromX, node.x, dt, 0.082);
      finger.fromY = approach(finger.fromY, node.y, dt, 0.082);
      if (remembering && !reduce.matches) {
        const mass = 1 - exp(-Math.max(0, time - finger.born) / 390);
        dust.silk(finger.fromX, finger.fromY, x, y, mass, 0);
      } else dust.thread(finger.fromX, finger.fromY, x, y, clock);
      dot(x, y, 3, '#fff');
    }
    for (let i = releases.length - 1; i >= 0; i--) {
      const release = releases[i];
      const u = Math.max(0, (time - release.at) / 1470);
      if (u >= 1 || reduce.matches) {
        releases.splice(i, 1);
        continue;
      }
      const target = nodes[(release.slot % 3) + 3];
      release.ax = approach(release.ax, target.x, dt, 0.18);
      release.ay = approach(release.ay, target.y, dt, 0.18);
      dust.silk(release.ax, release.ay, release.x, release.y, release.mass, u);
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 0.85;
  }
  function locate(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    const x = ((e.clientX - box.left) * span) / box.width - center,
      y = ((e.clientY - box.top) * h) / box.height - h / 2;
    if (glassMode) {
      const u = Math.max(0, Math.min(0.999, (x + center) / span - (0.09 * y) / h));
      return { slot: Math.floor(9 * u), x, y, near: true };
    }
    let best = Infinity,
      slot = 0;
    nodes.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < best) {
        best = d;
        slot = i;
      }
    });
    let nearest = -1;
    motif.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < best && d < (e.pointerType === 'touch' ? 26 : 16) ** 2) {
        best = d;
        slot = p.slot;
        nearest = i;
      }
    });
    if (bead !== nearest) dirty = true;
    bead = nearest;
    return { slot, x, y, near: nearest >= 0 || best < (s * 0.24) ** 2 };
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = locate(e);
    hover = pt.slot;
    dirty = true;
    const pending = e.pointerType === 'touch';
    const finger: Finger = {
      ...pt,
      fromX: pt.x,
      fromY: pt.y,
      when: e.timeStamp,
      born: e.timeStamp,
      pending,
    };
    fingers.set(e.pointerId, finger);
    if (!pending) sound(finger);
    else if (remembering) {
      // Give vertical scrolling first refusal. A deliberate stationary
      // touch should play without needing a horizontal drag.
      finger.timer = window.setTimeout(() => {
        if (!finger.pending || fingers.get(e.pointerId) !== finger) return;
        finger.pending = false;
        sound(finger);
        dirty = true;
      }, 185);
    }
  }
  function move(e: PointerEvent) {
    const pt = locate(e);
    const active = pt.near || fingers.has(e.pointerId) ? pt.slot : -1;
    if (hover !== active) {
      hover = active;
      dirty = true;
    }
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const pending = f.pending;
    if (pending) {
      const dx = Math.abs(pt.x - f.x),
        dy = Math.abs(pt.y - f.y);
      if (dy > 7 && dy > dx) window.clearTimeout(f.timer);
      if (dx < 7 || dx < dy) return;
      f.pending = false;
    }
    if (!glassMode && !remembering && !reduce.matches) dust.emit(f.x, f.y, pt.x, pt.y, e.timeStamp);
    f.x = pt.x;
    f.y = pt.y;
    dirty = true;
    if (!pending && (f.slot === pt.slot || e.timeStamp - f.when < 85)) return;
    f.slot = pt.slot;
    f.when = e.timeStamp;
    sound(f);
  }
  function end(e: PointerEvent) {
    const finger = fingers.get(e.pointerId);
    if (e.type === 'pointerup' && finger?.pending && Math.abs(locate(e).y - finger.y) < 12)
      pluck(finger.slot);
    if (finger) {
      lift(finger);
      if (remembering && !finger.pending && !reduce.matches) {
        releases.push({
          ax: finger.fromX,
          ay: finger.fromY,
          x: finger.x,
          y: finger.y,
          slot: finger.slot,
          at: e.timeStamp,
          mass: 1 - exp(-Math.max(0, e.timeStamp - finger.born) / 390),
        });
      }
    }
    fingers.delete(e.pointerId);
    hover = bead = -1;
    dirty = true;
  }
  resize();
  draw(performance.now());
  // Resizing clears both backing stores. Repaint before the browser
  // composites the first frame at the new size, without starting a second loop.
  const observer = new ResizeObserver(() => {
    resize();
    cancelAnimationFrame(raf);
    draw(performance.now());
  });
  observer.observe(canvas);
  observer.observe(surface);
  surface.addEventListener('webglcontextlost', preventLoss);
  surface.addEventListener('webglcontextrestored', restore);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', end);
  return () => {
    cancelAnimationFrame(raf);
    fingers.forEach(lift);
    particles?.dispose();
    glass?.dispose();
    rose?.dispose();
    observer.disconnect();
    moveStage?.cancel();
    surface.removeEventListener('webglcontextlost', preventLoss);
    surface.removeEventListener('webglcontextrestored', restore);
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', end);
    canvas.removeEventListener('pointercancel', end);
    canvas.removeEventListener('pointerleave', end);
  };
}
