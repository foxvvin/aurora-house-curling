// Synthesised rink audio: stone rumble, granite clicks, brush swish,
// crowd swells and a low aurora pad. No audio files — everything is
// WebAudio oscillators and filtered noise, started on first input.

let ctx = null, master = null, rumble = null, brush = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  startPad();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function noiseBuffer(seconds = 2) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function loopedNoise(filterType, freq, gainValue) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = filterType; filter.frequency.value = freq;
  const gain = ctx.createGain(); gain.gain.value = 0;
  src.connect(filter); filter.connect(gain); gain.connect(master); src.start();
  return { gain, filter, target: gainValue };
}

// The delivered stone's rumble follows its speed; sweeping adds the
// rhythmic brush swish on top.
export function setStoneAudio(speed, sweeping) {
  if (!ctx) return;
  if (!rumble) rumble = loopedNoise('lowpass', 220, 0.16);
  if (!brush) brush = loopedNoise('bandpass', 2600, 0.1);
  const t = ctx.currentTime;
  rumble.gain.gain.setTargetAtTime(Math.min(0.16, speed / 2600), t, 0.08);
  rumble.filter.frequency.setTargetAtTime(140 + speed * 0.5, t, 0.1);
  brush.gain.gain.setTargetAtTime(sweeping && speed > 30 ? 0.09 : 0, t, 0.05);
}

export function graniteClick(power) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator(); osc.type = 'sine';
  osc.frequency.setValueAtTime(1900 + Math.random() * 500, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.09);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(Math.min(0.5, 0.08 + power / 700), t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(gain); gain.connect(master); osc.start(t); osc.stop(t + 0.16);
}

export function crowdSwell(big = false) {
  if (!ctx) return;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(3);
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass';
  filter.frequency.value = 900; filter.Q.value = 0.6;
  const gain = ctx.createGain(); const t = ctx.currentTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(big ? 0.22 : 0.1, t + 0.35);
  gain.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.6 : 1.4));
  src.connect(filter); filter.connect(gain); gain.connect(master); src.start(t);
}

export function releaseWhoosh() {
  if (!ctx) return;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(1);
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
  const t = ctx.currentTime;
  filter.frequency.setValueAtTime(400, t);
  filter.frequency.linearRampToValueAtTime(1400, t + 0.25);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  src.connect(filter); filter.connect(gain); gain.connect(master); src.start(t);
}

function startPad() {
  // Two detuned triangles under everything — the aurora hum.
  for (const freq of [110, 164.8, 220]) {
    const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = freq;
    const gain = ctx.createGain(); gain.gain.value = 0.012;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + freq / 4000;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.006;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    osc.connect(gain); gain.connect(master); osc.start(); lfo.start();
  }
}
