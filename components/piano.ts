// One melody step per eighth of a viewport. The score reads in both directions.
export const melody = [
  72, 76, 79, 83, 81, 79, 76, 74, 72, 69, 72, 76, 79, 81, 84, 83, 81, 76, 74, 77, 81, 84, 86, 84, 83, 79,
  76, 74, 72, 67, 69, 71, 72,
];
const chords = [
  [36, 43, 52, 59, 62, 64],
  [33, 40, 48, 55, 59, 64],
  [41, 48, 57, 60, 64, 67],
  [38, 45, 53, 57, 60, 64],
  [40, 47, 55, 59, 62, 67],
  [33, 40, 52, 55, 60, 64],
  [41, 48, 52, 57, 60, 67],
  [43, 50, 53, 57, 60, 62],
];
const roots = Array.from({ length: 10 }, (_, i) => 36 + i * 6);
const eighth = 60 / 84 / 2;

export const isBlack = (key: number) => [1, 3, 6, 8, 10].includes(key % 12);
export const scoreIndex = (position: number) => Math.round(position * 8);

export function createPiano(onNote: (key: number, strength: number) => void) {
  const ctx = new AudioContext();
  const main = ctx.createGain();
  const room = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.6), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  room.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  room.connect(wet).connect(main);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -13;
  limiter.ratio.value = 5;
  main.connect(limiter).connect(ctx.destination);
  const samples = new Map<number, AudioBuffer>();
  const pending = new AbortController();
  const ready = Promise.all(
    roots.map(async (root) => {
      const response = await fetch('/piano/' + root + '.mp3', { signal: pending.signal });
      if (!response.ok) throw Error('Piano sample unavailable');
      samples.set(root, await ctx.decodeAudioData(await response.arrayBuffer()));
    }),
  );
  let timer = 0,
    step = 0,
    next = 0,
    cursor = 0;
  let active = false,
    disposed = false;
  let pendingKey: number | undefined;
  let queue: number[] = [];
  const lights = new Set<number>();

  function play(key: number, when: number, level: number, length: number) {
    const root = Math.max(36, Math.min(90, Math.round(key / 6) * 6));
    const voice = ctx.createBufferSource();
    voice.buffer = samples.get(root)!;
    voice.playbackRate.value = 2 ** ((key - root) / 12);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(level, when);
    envelope.gain.setTargetAtTime(0.0001, when + length, 0.21);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (key - 60) / 80;
    voice.connect(envelope).connect(pan);
    pan.connect(main);
    pan.connect(room);
    voice.start(when);
    voice.stop(when + length + 1.35);
    const light = window.setTimeout(
      () => {
        lights.delete(light);
        if (active) onNote(key, level);
      },
      (when - ctx.currentTime) * 1000,
    );
    lights.add(light);
  }

  function tick() {
    if (!active) return;
    next = Math.max(next, ctx.currentTime + 0.008);
    while (next < ctx.currentTime + 0.09) {
      const bar = Math.floor(step / 8) % chords.length;
      const beat = step % 8;
      const chord = chords[bar];
      const pattern = bar % 2 ? [0, 1, 2, 4, -1, 3, 2, 1] : [0, 1, 2, 3, 5, -1, 4, 2];
      const part = pattern[beat];
      if (part >= 0)
        play(
          chord[part],
          next,
          (beat === 0 ? 0.32 : 0.205) * (queue.length ? 0.76 : 1),
          beat === 0 ? 2.3 : 1.05,
        );
      if (beat === 3 || beat === 6) play(chord[beat === 3 ? 2 : 3], next + 0.018, 0.105, 0.85);
      // Catch up to a fast swipe with two sixteenths, never a burst of simultaneous attacks.
      const count = queue.length > 2 ? 2 : queue.length;
      for (let i = 0; i < count; i++) {
        const index = queue.shift()!;
        play(melody[index], next + (i * eighth) / 2, 0.52, 0.95);
      }
      next += eighth;
      step++;
    }
  }

  return {
    blocked() {
      return ctx.state === 'suspended';
    },
    resume() {
      return ctx.resume();
    },
    async start(index: number, volume: number, key?: number) {
      main.gain.value = volume;
      pendingKey = key;
      cursor = index;
      queue = key == null ? [index] : [];
      await Promise.all([ctx.resume(), ready]);
      if (disposed || active) return;
      active = true;
      if (pendingKey != null) play(pendingKey, ctx.currentTime, 0.58, 1.25);
      next = ctx.currentTime + 0.02;
      tick();
      timer = window.setInterval(tick, 30);
    },
    move(index: number) {
      if (cursor === index) return;
      const direction = Math.sign(index - cursor);
      if (queue.length && Math.sign(index - queue[0]) !== direction) queue = [];
      while (cursor !== index) {
        cursor += direction;
        queue.push(cursor);
      }
      queue = queue.slice(-5);
    },
    manual(key: number) {
      if (active) play(key, ctx.currentTime, 0.58, 1.25);
      else pendingKey = key;
    },
    volume(level: number) {
      main.gain.setTargetAtTime(level, ctx.currentTime, 0.025);
    },
    close() {
      active = false;
      disposed = true;
      pending.abort();
      window.clearInterval(timer);
      lights.forEach((id) => window.clearTimeout(id));
      main.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
      window.setTimeout(() => void ctx.close(), 75);
    },
  };
}
