// A quiet gap preserves the hammer attack. The two diffuse tails have
// independent reflections, with progressively less high-frequency energy.
export const defaultReverb = 0.72;

export function createRoom(ctx: BaseAudioContext, output: AudioNode) {
  const room = ctx.createConvolver();
  room.normalize = false;
  const rate = ctx.sampleRate;
  const ir = ctx.createBuffer(2, Math.floor(rate * 7.6), rate);
  const decay = Math.exp(-Math.log(1000) / (7.2 * rate));
  const rise = Math.exp(-1 / (0.085 * rate));
  const damping = Math.exp(-1 / (1.1 * rate));
  for (let c = 0; c < 2; c++) {
    const data = ir.getChannelData(c);
    const offset = Math.round((0.044 + c * 0.007) * rate);
    let bright = 1,
      early = 1,
      env = 1,
      filtered = 0;
    // Normalise the energy before damping, independent of the sample rate.
    let energy = 0;
    let seed = 91277 + 97 * c;
    for (let i = offset; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      const cutoff = 1150 + 4400 * bright;
      filtered += ((noise - filtered) * cutoff) / (cutoff + rate / (2 * Math.PI));
      const amp = env * (1 - early);
      data[i] = filtered * amp;
      energy += (amp * amp) / 3;
      early *= rise;
      env *= decay;
      bright *= damping;
    }
    const gain = 1 / Math.sqrt(energy);
    for (let i = offset; i < data.length; i++) data[i] *= gain;
    data[offset] = 0.19;
    data[offset + Math.round((0.032 - c * 0.011) * rate)] = -0.13;
  }
  room.buffer = ir;
  const input = ctx.createBiquadFilter();
  input.type = 'highpass';
  input.frequency.value = 165;
  input.Q.value = -0.5;
  const wet = ctx.createGain();
  wet.gain.value = defaultReverb;
  input.connect(room).connect(wet).connect(output);
  return {
    input,
    set(amount: number) {
      wet.gain.setTargetAtTime(amount, ctx.currentTime, 0.06);
    },
  };
}
