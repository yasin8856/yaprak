let context: AudioContext | null = null;

/**
 * Synthesises a paper rustle: filtered noise sweeping from bright to dull with a soft
 * landing. No audio file means nothing to download or license.
 */
export function playPageTurn(): void {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  const ctx = context;
  if (ctx.state === 'suspended') void ctx.resume();

  const duration = 0.42;
  const samples = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, samples, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let crackle = 1;
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    if (i % 90 === 0) crackle = 0.45 + Math.random() * 0.55;
    const swell = Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t);
    const landing = Math.exp(-(((t - 0.82) / 0.05) ** 2)) * 0.5;
    data[i] = (Math.random() * 2 - 1) * crackle * (swell + landing);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = 0.92 + Math.random() * 0.16;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.6;
  filter.frequency.setValueAtTime(4200, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(1300, ctx.currentTime + duration);
  const gain = ctx.createGain();
  gain.gain.value = 0.22;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}
