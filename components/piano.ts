import { attacks, eighth, length, score } from './fugue';
export { scoreIndex } from './fugue';
const roots = Array.from({ length: 10 }, (_, i) => 36 + i * 6);

export const isBlack = (key: number) => [1, 3, 6, 8, 10].includes(key % 12);

export function createPiano(
  onNote: (key: number, part: number, seconds: number) => void,
  onStep: (step: number) => void,
  reset?: () => void,
) {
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
  wet.gain.value = 0.155;
  room.connect(wet).connect(main);
  const channels = Array.from({ length: 4 }, () => {
    const bus = ctx.createGain();
    bus.connect(main);
    bus.connect(room);
    return bus;
  });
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
    cursor = 0,
    switchAt = 0;
  let active = false,
    disposed = false,
    followsScroll = true;
  let pendingKey: number | undefined;
  const lights = new Set<number>();
  const voices = new Set<GainNode>();

  function at(when: number, fn: () => void) {
    const id = window.setTimeout(
      () => {
        lights.delete(id);
        if (active) fn();
      },
      (when - ctx.currentTime) * 1000,
    );
    lights.add(id);
  }

  function play(key: number, when: number, level: number, seconds: number, part = 3) {
    const root = Math.max(36, Math.min(90, Math.round(key / 6) * 6));
    const voice = ctx.createBufferSource();
    voice.buffer = samples.get(root)!;
    voice.playbackRate.value = 2 ** ((key - root) / 12);
    const envelope = ctx.createGain();
    envelope.gain.value = 0;
    envelope.gain.setValueAtTime(level, when);
    envelope.gain.setTargetAtTime(0.0001, when + seconds, part === 3 ? 0.15 : 0.042);
    voices.add(envelope);
    voice.onended = () => voices.delete(envelope);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (key - 60) / 115 + [0.12, 0, -0.12, 0][part];
    voice.connect(envelope).connect(pan);
    pan.connect(channels[part]);
    voice.start(when);
    voice.stop(when + seconds + 0.85);
    at(when, () => onNote(key, part, seconds));
  }

  function jump(target: number) {
    cursor = target;
    switchAt = 0;
    if (!active) return;
    reset?.();
    const now = ctx.currentTime;
    lights.forEach((id) => clearTimeout(id));
    lights.clear();
    for (const gain of Array.from(voices)) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.012);
    }
    step = target;
    next = now + 0.035;
    // A seek inside a sustained bass pedal needs the remainder of that note.
    for (const n of score) {
      if (n.step >= target) break;
      if (n.step + n.duration > target)
        play(n.pitch, next, n.level * 0.8, (n.step + n.duration - target) * eighth, n.part);
    }
  }

  function tick() {
    if (!active) return;
    if (switchAt && ctx.currentTime >= switchAt) jump(cursor);
    next = Math.max(next, ctx.currentTime + 0.006);
    while (next < ctx.currentTime + 0.085) {
      const current = step;
      at(next, () => onStep(current));
      for (const n of attacks[current]) {
        play(n.pitch, next, n.level, n.duration * eighth * 0.97, n.part);
      }
      next += eighth;
      if (++step === length) {
        step = 0;
        next += 1.5;
      }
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
      await Promise.all([ctx.resume(), ready]);
      if (disposed || active) return;
      active = true;
      jump(cursor);
      if (pendingKey != null) play(pendingKey, ctx.currentTime, 0.58, 0.72);
      tick();
      timer = window.setInterval(tick, 24);
    },
    move(index: number) {
      if (!followsScroll || index === cursor) return;
      cursor = index;
      if (active) switchAt = ctx.currentTime + 0.125;
    },
    seek: jump,
    follow(enabled: boolean) {
      followsScroll = enabled;
      switchAt = 0;
    },
    focus(part: number | null) {
      channels.forEach((bus, i) =>
        bus.gain.setTargetAtTime(part === null || part === i || i === 3 ? 1 : 0.16, ctx.currentTime, 0.03),
      );
    },
    manual(key: number) {
      if (active) play(key, ctx.currentTime, 0.58, 0.72);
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
