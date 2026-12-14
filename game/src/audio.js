// Emberfall Tactics — all sound is WebAudio synthesis, no audio files.
// A low string-ish drone under the title, plucked notes for the UI,
// and short shaped noises for steel, arrows, fire and falling foes.

let ctx = null, master = null, muted = false, droneNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0, type = 'bandpass') {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = 0.9;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0);
}

export function play(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'select': tone(660, 0.09, 'triangle', 0.12); tone(990, 0.07, 'triangle', 0.07, null, 0.04); break;
    case 'step': noise(0.07, 0.05, 500); break;
    case 'swing': noise(0.16, 0.14, 2400); tone(320, 0.14, 'sawtooth', 0.03, 140); break;
    case 'shoot': noise(0.2, 0.1, 3200); tone(900, 0.18, 'sine', 0.05, 300); break;
    case 'hit': noise(0.12, 0.22, 700); tone(140, 0.16, 'square', 0.1, 70); break;
    case 'crit': noise(0.2, 0.28, 900); tone(880, 0.25, 'square', 0.08, 220); tone(1320, 0.2, 'triangle', 0.1, null, 0.03); break;
    case 'nova': noise(0.55, 0.3, 380, 0, 'lowpass'); tone(90, 0.55, 'sine', 0.28, 38); noise(0.4, 0.12, 1800, 0.05); break;
    case 'heal': [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.1, null, i * 0.09)); break;
    case 'dash': noise(0.25, 0.1, 1600); tone(500, 0.22, 'sine', 0.05, 1100); break;
    case 'fall': tone(220, 0.4, 'triangle', 0.14, 55); noise(0.3, 0.12, 400, 0.05, 'lowpass'); break;
    case 'turn': tone(392, 0.18, 'triangle', 0.12); tone(587, 0.22, 'triangle', 0.12, null, 0.12); break;
    case 'error': tone(180, 0.15, 'square', 0.06, 140); break;
    case 'miss': noise(0.18, 0.07, 2600); tone(700, 0.16, 'sine', 0.035, 240); break;
    case 'shield': tone(523, 0.22, 'triangle', 0.09); tone(784, 0.28, 'triangle', 0.08, null, 0.07); break;
    case 'stun': tone(1175, 0.3, 'square', 0.045, 880); tone(1568, 0.24, 'triangle', 0.06, null, 0.08); break;
    case 'burn': noise(0.32, 0.09, 900); tone(196, 0.3, 'sawtooth', 0.03, 98); break;
    case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, 'triangle', 0.14, null, i * 0.14)); break;
    case 'defeat': [330, 294, 262, 196].forEach((f, i) => tone(f, 0.7, 'triangle', 0.13, null, i * 0.2)); break;
  }
}

// A quiet two-note drone for the title and battle ambience.
export function startDrone() {
  if (!ctx || droneNodes) return;
  const g = ctx.createGain(); g.gain.value = 0.035; g.connect(master);
  const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = 110;
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 164.8;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.015;
  lfo.connect(lfoG); lfoG.connect(g.gain);
  o1.connect(g); o2.connect(g);
  o1.start(); o2.start(); lfo.start();
  droneNodes = [o1, o2, lfo, g];
}
