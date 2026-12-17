// These grains stay attached to the paper or inherit the gesture's motion.
// Assign a seed once so a still pointer never produces flicker.
export function createDust(ctx: CanvasRenderingContext2D) {
  const samples = Float32Array.from({ length: 4096 }, () => Math.random());
  const seed = (i: number) => samples[i % samples.length];
  const trail = Array.from({ length: 1600 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, time: -Infinity }));
  let cursor = 0;
  function emit(x: number, y: number, toX: number, toY: number, time: number) {
    const dx = toX - x,
      dy = toY - y;
    const length = Math.hypot(dx, dy);
    if (length < 0.5) return;
    // Sample by distance, so a trackpad and a mouse leave the same density.
    const count = Math.min(160, Math.ceil(length * 1.6));
    for (let i = 0; i < count; i++) {
      const p = trail[cursor];
      const t = (i + seed(cursor)) / count;
      const normal = ((cursor % 5) - 2) * 16;
      p.x = x + t * dx;
      p.y = y + t * dy;
      p.vx = (-normal * dy) / length + (seed(cursor + 2000) - 0.5) * 24;
      p.vy = (normal * dx) / length + (seed(cursor + 600) - 0.5) * 24;
      p.time = time;
      cursor = (cursor + 1) % trail.length;
    }
  }
  function draw(time: number) {
    ctx.fillStyle = '#fff0d3';
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      const age = Math.max(0, (time - p.time) / 1620);
      if (age >= 1) continue;
      const drift = 1 - Math.exp(-2.6 * age);
      const size = 0.7 + 1.65 * seed(i + 420) ** 3;
      const curl = age * 8 * Math.sin(age * 4 + i * 1.8);
      ctx.globalAlpha = (0.38 + 0.62 * seed(i)) * (1 - age) ** 1.7;
      ctx.fillRect(p.x + p.vx * drift + curl, p.y + p.vy * drift - 42 * age * age, size, size);
    }
    ctx.globalAlpha = 1;
  }
  function staff(
    span: number,
    center: number,
    phase: number,
    y: (u: number, line: number) => number,
  ) {
    const count = Math.min(700, Math.ceil(span / 2.8));
    ctx.fillStyle = '#eed6ad';
    for (let line = -2; line <= 2; line++) {
      ctx.globalAlpha = line === 0 ? 0.48 : 0.31;
      for (let i = 0; i < count; i++) {
        const index = (line + 2) * count + i;
        const u = (i + seed(index)) / count;
        const offset = seed(index + 837);
        const size = 0.6 + seed(index + 1637) ** 3;
        const drift = (0.7 + offset ** 4 * 7) * Math.sin(phase + index * 5.21);
        ctx.fillRect(u * span - center, y(u, line) + drift, size, size);
      }
    }
    ctx.globalAlpha = 1;
  }
  function thread(ax: number, ay: number, bx: number, by: number, phase: number) {
    ctx.fillStyle = '#e6f9f0';
    const count = Math.min(190, Math.ceil(Math.hypot(ax - bx, ay - by) * 0.9));
    for (let i = 0; i < count; i++) {
      const t = (i + seed(i)) / count;
      const angle = i * 2.4 + phase * 2;
      const spread = (1 + seed(i + 400) * 10) * t * (1 - t);
      const size = 0.7 + seed(i + 30);
      ctx.globalAlpha = 0.35 + 0.52 * seed(i + 90);
      ctx.fillRect(
        bx + (ax - bx) * (1 - t) ** 2 + spread * Math.sin(angle),
        ay + (by - ay) * t * t + spread * Math.cos(angle),
        size,
        size,
      );
    }
    ctx.globalAlpha = 1;
  }
  return {
    emit,
    draw,
    staff,
    thread,
    clear: () => {
      for (const p of trail) p.time = -Infinity;
    },
  };
}
