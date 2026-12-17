// C is at twelve o'clock in both the listening guide and the instrument.
export const pitchAngle = (pitch: number) => (pitch * Math.PI) / 6;
export function pointOnCircle(pitch: number, radius: number) {
  const a = pitchAngle(pitch);
  return { x: radius * Math.sin(a), y: -radius * Math.cos(a) };
}

const distance = (from: number, to: number) => to - from - 12 * Math.round((to - from) / 12);
export function createTriangle(pcs: number[]) {
  const vertices = pcs.map((pc) => ({ pc, position: pc, goal: pc, speed: 0 }));
  function retune(next: number[]) {
    // Preserve cyclic order around the circle. Prefer common tones, then
    // minimise total travel. Each optical band keeps its own history.
    let best = Infinity,
      rotation = 0;
    for (let r = 0; r < 3; r++) {
      let cost = 0;
      vertices.forEach(({ pc }, i) => {
        const d = distance(pc, next[(i + r) % 3]);
        cost += d === 0 ? 0 : 120 + d * d;
      });
      if (cost < best) {
        best = cost;
        rotation = r;
      }
    }
    vertices.forEach((v, i) => {
      const pc = next[(i + rotation) % 3];
      v.goal += distance(v.goal, pc);
      v.pc = pc;
    });
  }
  function update(dt: number, still: boolean) {
    // Analytic critically damped spring. Preserve velocity on a new chord.
    const rate = 11,
      decay = Math.exp(-rate * dt);
    for (const v of vertices) {
      const x = v.position - v.goal;
      const a = v.speed + rate * x;
      v.position = v.goal + (still ? 0 : (x + a * dt) * decay);
      v.speed = still ? 0 : (v.speed - rate * a * dt) * decay;
    }
  }
  return { vertices, retune, update };
}
