import { pulse, performancePart } from './phrasing';
import { createRoom } from './room';
import { attacks, eighth, harmony, length, score } from './fugue';
const roots = [...Array.from({ length: 10 }, (_, i) => 36 + i * 6), 45];

// One gate per pointer. A tap can end before the samples have decoded.
export type KeyGate = { up: boolean; damp?: () => void; shorten?: (seconds: number) => void };
export function preparePiano() {
  const ctx = new AudioContext();
  const main = ctx.createGain();
  const room = createRoom(ctx, main);
  return { ctx, main, room };
}

export function createPiano(
  onNote: (
    key: number,
    part: number,
    seconds: number,
    level: number,
    pedal: number,
    index?: number,
    gate?: KeyGate,
  ) => void,
  onStep: (step: number) => void,
  reset?: () => void,
  prepared = preparePiano(),
  onEnd?: () => void,
) {
  const { ctx, main, room } = prepared;
  const felt = ctx.createBiquadFilter();
  felt.type = 'highshelf';
  felt.frequency.value = 1500;
  felt.gain.value = -7.5;
  felt.connect(main);
  felt.connect(room.input);
  const channels = Array.from({ length: 4 }, () => {
    const bus = ctx.createGain();
    bus.connect(felt);
    return bus;
  });
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -13;
  limiter.ratio.value = 5;
  main.connect(limiter).connect(ctx.destination);
  // Read the rendered mix, including the room return. The analyser is a
  // passive tap so this does not add a second output or delay playback.
  const meter = ctx.createAnalyser();
  meter.fftSize = 8192;
  meter.smoothingTimeConstant = 0.42;
  limiter.connect(meter);
  const bins = new Float32Array(meter.frequencyBinCount);
  const binHz = ctx.sampleRate / meter.fftSize;
  const partials = Array.from(
    { length: Math.min(bins.length, Math.floor(2100 / binHz)) },
    (_, i) => {
      if (i * binHz < 72) return -1;
      return Math.round(69 + 12 * Math.log2((i * binHz) / 440)) % 12;
    },
  );
  const power = new Float32Array(12);
  function spectrum() {
    meter.getFloatFrequencyData(bins);
    power.fill(0);
    for (let i = 0; i < partials.length; i++) {
      const pc = partials[i];
      if (pc >= 0 && bins[i] > -98) power[pc] += 10 ** (bins[i] / 10);
    }
    return power;
  }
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
  let period = eighth;
  let active = false,
    disposed = false,
    expressive = true,
    followsScroll = false;
  const waiting = new Map<KeyGate | undefined, number>();
  const plucks = new Map<GainNode, { key: number; gate?: KeyGate; when: number }>();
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

  function play(
    key: number,
    when: number,
    level: number,
    seconds: number,
    part = 3,
    endStep?: number,
    pedal = 0,
    index?: number,
    gate?: KeyGate,
  ) {
    const root = key === 45 ? 45 : Math.max(36, Math.min(90, Math.round(key / 6) * 6));
    const voice = ctx.createBufferSource();
    voice.buffer = samples.get(root)!;
    voice.playbackRate.value = 2 ** ((key - root) / 12);
    const envelope = ctx.createGain();
    envelope.gain.value = 0;
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, when + 0.018);
    if (endStep != null && endStep < length) holds.set(envelope, endStep);
    else if (pedal > 0) {
      // The lifted key decays in the open pedal, then the damper closes.
      envelope.gain.setTargetAtTime(0.0001, when + seconds, 0.45);
      envelope.gain.setTargetAtTime(0.0001, when + seconds + pedal, 0.105);
    } else envelope.gain.setTargetAtTime(0.0001, when + seconds, part === 3 ? 0.21 : 0.145);
    if (gate && !gate.up) {
      gate.damp = () => {
        if (!plucks.has(envelope)) return;
        // Settle into the room even on a very quick brush of the key.
        const lift = Math.max(when + 0.32, ctx.currentTime);
        envelope.gain.setTargetAtTime(0.0001, lift, 0.23);
        gate.shorten?.(lift - when);
      };
    }
    voices.add(envelope);
    if (part === 3) plucks.set(envelope, { key, gate, when });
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
    voice.stop(when + seconds + pedal + 1.35);
    if (part === 3 && when < boundary.time) releaseDissonances(boundary.after, boundary.time);
    at(when, () =>
      onNote(key, part, gate?.up ? Math.min(0.55, seconds) : seconds, level, pedal, index, gate),
    );
  }

  function releaseDissonances(index: number, when: number) {
    if (!plucks.size) return;
    const { pcs } = harmony(index);
    plucks.forEach(({ key, gate, when: start }, gain) => {
      if (pcs.includes(key % 12)) return;
      gain.gain.cancelScheduledValues(when);
      gain.gain.setTargetAtTime(0, when, 0.028);
      gate?.shorten?.(Math.max(0, when - start));
      plucks.delete(gain);
    });
  }

  function pluck(slot: number, gate?: KeyGate) {
    if (!active) {
      waiting.set(gate, slot);
      return;
    }
    const now = ctx.currentTime;
    const index = now < boundary.time ? boundary.before : boundary.after;
    const pitch = harmony(index).notes[slot];
    if (gate) {
      play(pitch, now, 0.42 - slot * 0.008, gate.up ? 0.55 : 3.8, 3, undefined, 0, undefined, gate);
    } else play(pitch, now, 0.49 - slot * 0.009, 1.18);
  }

  function jump(target: number) {
    step = target;
    if (!active) return;
    // A seek can start a new performance after the last chord has decayed.
    if (!timer) timer = window.setInterval(tick, 24);
    previousTime = ctx.currentTime;
    lift = speed = 0;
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
    // Keep the instrument and its reverb alive for free play. Stop only
    // the score clock, after the last eighth has actually sounded.
    if (step === length) {
      if (ctx.currentTime >= next) {
        window.clearInterval(timer);
        timer = 0;
        onEnd?.();
      }
      return;
    }
    // Integrate distance in viewport units. A flick, trackpad and wheel use
    // the same time constants, independent of their event frequency.
    const dt = Math.max(0, ctx.currentTime - previousTime);
    previousTime = ctx.currentTime;
    speed *= Math.exp(-dt / 0.32);
    const target = Math.tanh(speed / 1.15);
    lift += (target - lift) * (1 - Math.exp(-dt / (target > lift ? 0.75 : 1.6)));

    next = Math.max(next, ctx.currentTime + 0.006);
    while (next < ctx.currentTime + 0.085) {
      const current = step;
      const interval = (eighth * (expressive ? pulse[current] : 1)) / (1 + 0.06 * lift);
      period = interval;
      boundary = { before: boundary.after, after: current, time: next };
      holds.forEach((end, gain) => {
        if (end !== current) return;
        gain.gain.setTargetAtTime(0.0001, next, 0.145);
        holds.delete(gain);
      });
      releaseDissonances(current, next);
      at(next, () => onStep(current));
      for (const n of attacks[current]) {
        if (!expressive) {
          play(
            n.pitch,
            next,
            n.level,
            n.duration * interval,
            n.part,
            n.step + n.duration,
            0,
            n.index,
          );
          continue;
        }
        const take = performancePart[n.index];
        let duration = 0;
        for (let i = current; i < current + n.duration; i++) {
          duration += (eighth * pulse[i]) / (1 + 0.06 * lift);
        }
        const held = Math.max(0.055, duration * take.gate - take.delay);
        play(n.pitch, next + take.delay, take.level, held, n.part, undefined, take.pedal, n.index);
      }
      next += interval;
      if (++step === length) break;
    }
  }

  return {
    blocked() {
      return ctx.state === 'suspended';
    },
    resume() {
      return ctx.resume();
    },
    async start(index: number, volume: number, slot?: number, gate?: KeyGate) {
      main.gain.value = volume;
      if (slot != null) waiting.set(gate, slot);
      step = index;
      await Promise.all([ctx.resume(), ready]);
      if (disposed || active) return;
      active = true;
      jump(step);
      const queued = Array.from(waiting);
      waiting.clear();
      // During a cold start keep a live finger or the last completed tap.
      queued.forEach(([key, n], i) => {
        if (!key?.up || i === queued.length - 1) pluck(n, key);
      });
      tick();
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
        bus.gain.setTargetAtTime(
          part === null || part === i || i === 3 ? 1 : 0.16,
          ctx.currentTime,
          0.03,
        ),
      );
    },
    // Continuous eighth-note phase for the visual pickup, including lookahead.
    position() {
      if (!active) return undefined;
      const relative = (ctx.currentTime - boundary.time) / period;
      if (relative < 0 && boundary.after === boundary.before) return boundary.after;
      return boundary.after + Math.min(1, relative);
    },
    spectrum,
    phrase(enabled: boolean) {
      expressive = enabled;
    },
    manual: pluck,
    reverb: room.set,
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
