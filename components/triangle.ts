// C is at twelve o'clock in both the listening guide and the instrument.
export const pitchAngle = (pitch: number) => (pitch * Math.PI) / 6;
export function pointOnCircle(pitch: number, radius: number) {
  const a = pitchAngle(pitch);
  return { x: radius * Math.sin(a), y: -radius * Math.cos(a) };
}

export const anchor = 0.46;
export const circle = Array.from({ length: 12 }, (_, pc) => pointOnCircle(pc, anchor));

const distance = (from: number, to: number) => to - from - 12 * Math.round((to - from) / 12);
export function createTriangle(pcs: number[]) {
  // The three fabric folds have permanent bearings. Only their spectra
  // change. The 12 light sources and every chord outline are stationary.
  const vertices = pcs.map((pc) => ({ pc, bearing: pitchAngle(pc) }));
  const layers = [{ pcs, level: 1, drive: 1 }];
  const levels = new Float32Array(12);
  let current = layers[0];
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
      v.pc = pc;
    });
    const existing = layers.find((layer) => layer.pcs[0] === next[0] && layer.pcs[1] === next[1]);
    current = existing ?? { pcs: next, level: 0, drive: 0 };
    if (!existing) layers.push(current);
  }
  function update(dt: number, still: boolean) {
    // Two cascaded exponential filters, integrated exactly. Existing light
    // persists through a fast succession of chords. Weights sum to one,
    // so a shared pitch doesn't dip when the other two change.
    const t = dt / 0.245;
    const decay = Math.exp(-t);
    levels.fill(0);
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i],
        target = Number(layer === current);
      const delta = layer.drive - target;
      layer.level = still ? target : target + (layer.level - target + t * delta) * decay;
      layer.drive = still ? target : target + delta * decay;
      if (!target && layer.level < 0.0001 && layer.drive < 0.0001) {
        layers.splice(i, 1);
        continue;
      }
      for (const pc of layer.pcs) levels[pc] += layer.level;
    }
  }
  return { vertices, layers, levels, retune, update };
}
