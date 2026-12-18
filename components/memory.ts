import { attacks, subjects } from './fugue';
import { opening } from './staff';
import { circle, pitchAngle } from './triangle';
import { constellation, type Point } from './ribbons';

// Only actual subject attacks are engraved. Inversions and fragments need
// their own pitches; the common rhythm supplies the index into the subject.
const entries = subjects.map(([bar, part]) => ({ start: (bar - 1) * 8, part, span: 32 }));
entries.push({ start: 69 * 8 + 4, part: 2, span: 12 });
const marks = new Map<number, { beat: number; part: number; x: number; y: number }>();
entries.forEach(({ start, part, span }) => {
  opening.forEach(({ step }, beat) => {
    if (step >= span) return;
    const voice = start === 46 * 8 && step < 4 ? 1 : part;
    const n = attacks[start + step]?.find((note) => note.part === voice);
    if (!n) return;
    const t = step / 32;
    const angle = pitchAngle(n.pitch % 12) + 0.35 * (t - 0.5) + 0.064 * Math.sin(8 * t);
    const r = 0.55 + 0.31 * t + 0.046 * (1 - part) + 0.04 * Math.sin(11 * t);
    marks.set(n.index, { beat, part: voice, x: Math.sin(angle) * r, y: -Math.cos(angle) * r });
  });
});

const colours = ['#ffe2ac', '#b8e9e6', '#d3c9ff'];
const grains = constellation(360);
const glow = (age: number) => (age < 0 ? 0 : (1 - Math.exp(-age / 0.09)) * Math.exp(-age / 0.83));
type Mark = NonNullable<ReturnType<typeof marks.get>> & {
  at: number;
  strength: number;
  reply: number;
  source?: Mark;
};

export function createMemory() {
  const history: Mark[] = [];
  const staff = new Float32Array(opening.length);
  const wells = new Float32Array(12);
  function clear() {
    history.length = 0;
    staff.fill(0);
    wells.fill(0);
  }
  function record(index: number, level: number, time: number) {
    const point = marks.get(index);
    if (!point) return;
    // Answer the last occurrence of the same rhythmic position in a
    // different voice. Even overlapping entries retain independent clocks.
    let source: Mark | undefined;
    for (let i = history.length - 1; i >= 0; i--) {
      const prior = history[i];
      if (prior.beat === point.beat && prior.part !== point.part) {
        prior.reply = time;
        source = prior;
        break;
      }
    }
    history.push({
      ...point,
      at: time,
      strength: Math.min(1.3, level / 0.36),
      reply: -Infinity,
      source,
    });
  }
  function field(lamps: Float32Array, levels: Float32Array, dt: number) {
    for (let i = 0; i < 12; i++) {
      const k = 4 * i;
      const intensity = Math.max(lamps[k], lamps[k + 1], lamps[k + 2]);
      const target = 0.3 * levels[i] + 0.29 * intensity + 0.26 * lamps[k + 3];
      wells[i] += (target - wells[i]) * (1 - Math.exp(-dt / 0.28));
    }
  }
  // Contract both the centreline and its cross-section. Bound the sum
  // near adjacent semitones so a new harmony cannot pull a fold inside out.
  function attract(v: Point, s: number) {
    if (s <= 0) return;
    let dx = 0,
      dy = 0,
      total = 0;
    for (let i = 0; i < 12; i++) {
      if (wells[i] < 0.002) continue;
      const x = circle[i].x * s - v.x,
        y = circle[i].y * s - v.y;
      const q = 1 - (x * x + y * y) / (0.21 * s * s);
      if (q <= 0) continue;
      const amount = q * q * wells[i];
      dx += amount * x;
      dy += amount * y;
      total += amount;
    }
    const gain = 0.77 / (1 + total);
    v.x += dx * gain;
    v.y += dy * gain;
    v.u *= 1 - total * gain;
    v.v *= 1 - total * gain;
  }

  function draw(ctx: CanvasRenderingContext2D, s: number, time: number, still: boolean) {
    staff.fill(0);
    const scale = Math.min(1.25, Math.max(0.7, s / 300));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mark of history) {
      const age = (time - mark.at) * 0.001;
      const echo = (time - mark.reply) * 0.001;
      const pulse = glow(age) * mark.strength + 0.72 * glow(echo);
      staff[mark.beat] = Math.max(staff[mark.beat], pulse);
      const trace = (0.26 / (1 + age * 0.18) + 0.047) * (1 - Math.exp(-Math.max(0, age) * 6));
      const power = Math.min(1, trace + 1.08 * pulse);
      const x = s * mark.x,
        y = s * mark.y;
      const radius = scale * (still ? 13 : 17 - 8 * pulse);
      ctx.fillStyle = colours[mark.part];
      ctx.globalAlpha = power * 0.87;
      ctx.beginPath();
      ctx.arc(x, y, scale * (1.4 + 1.35 * pulse), 0, Math.PI * 2);
      ctx.fill();
      // A faint filament connects a statement and its answer only
      // during their shared attack. Its curve is fixed in pitch space.
      if (mark.source && age >= 0 && age < 2.8) {
        const dx = s * mark.source.x - x,
          dy = s * mark.source.y - y;
        const count = Math.min(195, Math.round(Math.hypot(dx, dy) * 0.53));
        ctx.globalAlpha = 0.52 * glow(age);
        for (let j = 0; j < count; j++) {
          const k = ((j + mark.beat * 11) % 360) * 4;
          const t = (j + grains[k]) / count;
          const bend = t * (1 - t) * (0.68 + 0.16 * (grains[k + 1] - 0.5));
          const side = 0.7 + 0.75 * grains[k + 2];
          ctx.fillRect(x + t * dx - dy * bend, y + t * dy + dx * bend, side, side);
        }
      }
      if (power < 0.065) continue;
      ctx.globalAlpha = 0.42 * power;
      for (let j = 0; j < 54; j++) {
        const k = ((j + mark.beat * 13) % 360) * 4;
        const a = grains[k] * Math.PI * 2,
          r = radius * grains[k + 1] ** 2;
        const size = scale * (0.5 + grains[k + 2]);
        ctx.fillRect(x + r * Math.cos(a), y + r * Math.sin(a), size, size);
      }
    }
    ctx.restore();
  }
  return { clear, record, field, attract, draw, staff };
}
