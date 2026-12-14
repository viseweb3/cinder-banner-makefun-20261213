// All sound is synthesized with WebAudio — no files, no network.
// A soft wind-and-ember pad under short percussive cues for moves,
// strikes, heals and banners. M toggles mute.

let ctx = null;
let master = null;
let muted = false;
let padStarted = false;

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return true;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

function tone(freq, dur, type, gain, slideTo) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain, filterFreq) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

export function startAmbience() {
  if (padStarted || !ensure()) return;
  padStarted = true;
  // Two detuned low sines breathing slowly: a war-camp drone.
  for (const freq of [110, 164.8]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.value = 0.035;
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 0.018;
    lfo.connect(lfoGain).connect(g.gain);
    osc.connect(g).connect(master);
    osc.start();
    lfo.start();
  }
}

export const sfx = {
  select() { tone(660, 0.08, 'triangle', 0.12, 880); },
  step() { noise(0.07, 0.05, 700); },
  swing() { noise(0.16, 0.16, 2400); tone(220, 0.14, 'sawtooth', 0.05, 90); },
  shoot() { tone(1180, 0.16, 'triangle', 0.1, 420); noise(0.1, 0.06, 3200); },
  fire() { noise(0.34, 0.2, 1100); tone(180, 0.3, 'sawtooth', 0.07, 60); },
  hit() { noise(0.12, 0.22, 900); tone(140, 0.12, 'square', 0.08, 70); },
  miss() { noise(0.14, 0.07, 3600); },
  heal() { tone(523, 0.22, 'sine', 0.12); setTimeout(() => tone(784, 0.3, 'sine', 0.12), 110); },
  frost() { tone(1560, 0.3, 'sine', 0.1, 620); noise(0.2, 0.05, 5000); },
  felled() { tone(392, 0.4, 'triangle', 0.14, 98); noise(0.3, 0.12, 600); },
  banner() { tone(196, 0.35, 'triangle', 0.16); setTimeout(() => tone(294, 0.4, 'triangle', 0.16), 140); },
  victory() { [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'triangle', 0.15), i * 160)); },
  defeat() { [330, 262, 196, 147].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.14), i * 200)); },
  denied() { tone(160, 0.12, 'square', 0.07, 120); },
};
