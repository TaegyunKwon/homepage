import { attacks, eighth, harmony, length, score } from './fugue';
const roots = [...Array.from({ length: 10 }, (_, i) => 36 + i * 6), 45];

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
  wet.gain.value = 0.22;
  room.connect(wet).connect(main);
  const felt = ctx.createBiquadFilter();
  felt.type = 'highshelf';
  felt.frequency.value = 1500;
  felt.gain.value = -7.5;
  felt.connect(main);
  felt.connect(room);
  const channels = Array.from({ length: 4 }, () => {
    const bus = ctx.createGain();
    bus.connect(felt);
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
    speed = 0,
    lift = 0,
    previousTime = 0;
  // The scheduler can be one eighth ahead of the note actually heard.
  let boundary = { before: 0, after: 0, time: 0 };
  let active = false,
    disposed = false,
    followsScroll = true;
  let pendingSlot: number | undefined;
  const plucks = new Map<GainNode, number>();
  // Time a long pedal's release against the score even if tempo changes while it rings.
  const holds = new Map<GainNode, number>();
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

  function play(key: number, when: number, level: number, seconds: number, part = 3, endStep?: number) {
    const root = key === 45 ? 45 : Math.max(36, Math.min(90, Math.round(key / 6) * 6));
    const voice = ctx.createBufferSource();
    voice.buffer = samples.get(root)!;
    voice.playbackRate.value = 2 ** ((key - root) / 12);
    const envelope = ctx.createGain();
    envelope.gain.value = 0;
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, when + 0.018);
    if (endStep != null && endStep < length) holds.set(envelope, endStep);
    else envelope.gain.setTargetAtTime(0.0001, when + seconds, part === 3 ? 0.21 : 0.145);
    voices.add(envelope);
    if (part === 3) plucks.set(envelope, key);
    voice.onended = () => {
      voices.delete(envelope);
      holds.delete(envelope);
      plucks.delete(envelope);
    };
    const pan = ctx.createStereoPanner();
    pan.pan.value = (key - 60) / 80 + [0.045, 0, -0.045, 0][part];
    voice.connect(envelope).connect(pan);
    pan.connect(channels[part]);
    voice.start(when);
    voice.stop(when + seconds + 1.35);
    if (part === 3 && when < boundary.time) releaseDissonances(boundary.after, boundary.time);
    at(when, () => onNote(key, part, seconds));
  }

  function releaseDissonances(index: number, when: number) {
    if (!plucks.size) return;
    const { pcs } = harmony(index);
    plucks.forEach((key, gain) => {
      if (pcs.includes(key % 12)) return;
      gain.gain.cancelScheduledValues(when);
      gain.gain.setTargetAtTime(0, when, 0.028);
      plucks.delete(gain);
    });
  }

  function pluck(slot: number) {
    if (!active) {
      pendingSlot = slot;
      return;
    }
    const now = ctx.currentTime;
    const index = now < boundary.time ? boundary.before : boundary.after;
    const pitch = harmony(index).notes[slot];
    play(pitch, now, 0.49 - slot * 0.009, 1.18);
  }

  function jump(target: number) {
    step = target;
    if (!active) return;
    reset?.();
    const now = ctx.currentTime;
    lights.forEach((id) => clearTimeout(id));
    lights.clear();
    for (const gain of Array.from(voices)) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.012);
    }
    plucks.clear();
    holds.clear();
    boundary = { before: target, after: target, time: now };
    next = now + 0.035;
    // A seek inside a sustained bass pedal needs the remainder of that note.
    for (const n of score) {
      if (n.step >= target) break;
      if (n.step + n.duration > target)
        play(
          n.pitch,
          next,
          n.level * 0.8,
          (n.step + n.duration - target) * eighth,
          n.part,
          n.step + n.duration,
        );
    }
  }

  function tick() {
    if (!active) return;
    // Integrate distance in viewport units. A flick, trackpad and wheel use
    // the same time constants, independent of their event frequency.
    const dt = Math.max(0, ctx.currentTime - previousTime);
    previousTime = ctx.currentTime;
    speed *= Math.exp(-dt / 0.32);
    const target = Math.tanh(speed / 1.15);
    lift += (target - lift) * (1 - Math.exp(-dt / (target > lift ? 0.32 : 0.88)));
    const interval = eighth / (1 + 0.2 * lift);
    next = Math.max(next, ctx.currentTime + 0.006);
    while (next < ctx.currentTime + 0.085) {
      const current = step;
      boundary = { before: boundary.after, after: current, time: next };
      holds.forEach((end, gain) => {
        if (end !== current) return;
        gain.gain.setTargetAtTime(0.0001, next, 0.145);
        holds.delete(gain);
      });
      releaseDissonances(current, next);
      at(next, () => onStep(current));
      for (const n of attacks[current]) {
        play(n.pitch, next, n.level, n.duration * interval, n.part, n.step + n.duration);
      }
      next += interval;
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
    async start(index: number, volume: number, slot?: number) {
      main.gain.value = volume;
      pendingSlot = slot;
      step = index;
      await Promise.all([ctx.resume(), ready]);
      if (disposed || active) return;
      active = true;
      previousTime = ctx.currentTime;
      jump(step);
      if (pendingSlot != null) pluck(pendingSlot);
      tick();
      timer = window.setInterval(tick, 24);
    },
    move(distance: number) {
      if (active && followsScroll) speed = Math.min(3.5, speed + distance / 0.32);
    },
    seek: jump,
    follow(enabled: boolean) {
      followsScroll = enabled;
      speed = 0;
    },
    focus(part: number | null) {
      channels.forEach((bus, i) =>
        bus.gain.setTargetAtTime(part === null || part === i || i === 3 ? 1 : 0.16, ctx.currentTime, 0.03),
      );
    },
    manual: pluck,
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
