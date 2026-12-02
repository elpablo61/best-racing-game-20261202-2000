// Ember Coast Grand Prix — sound, synthesized, no audio files.
// One job: every sound the game makes, built from oscillators and
// filtered noise in the Web Audio API, so the game ships zero audio
// assets and still has an engine, skids, countdown beeps and a fanfare.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidNoise: null,
    skidGain: null,
    muted: false,
    started: false,
  };
}

// Browsers only let audio start after a gesture: call from the first
// key press or click. Until then the game is silent, never broken.
export function ensureAudio(audio) {
  if (audio.started) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    audio.ctx = ctx;
    audio.master = ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(ctx.destination);

    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc2 = ctx.createOscillator();
    audio.engineOsc2.type = 'square';
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    audio.engineOsc.connect(engineFilter);
    audio.engineOsc2.connect(engineFilter);
    engineFilter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    audio.engineOsc2.start();

    // Skid: looped white noise through a bandpass, gain follows drift.
    const len = ctx.sampleRate * 1;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 800;
    band.Q.value = 0.8;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    src.connect(band);
    band.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    src.start();
    audio.skidNoise = src;
    audio.started = true;
  } catch {
    audio.started = false;
  }
}

export function setEngine(audio, speedNorm, throttle) {
  if (!audio.started || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  const rpm = 55 + speedNorm * 165 + throttle * 22;
  audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
  audio.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.06);
  audio.engineGain.gain.setTargetAtTime(
    audio.muted ? 0 : 0.05 + speedNorm * 0.06 + throttle * 0.03,
    t,
    0.08,
  );
}

export function setSkid(audio, amount) {
  if (!audio.started || !audio.ctx) return;
  audio.skidGain.gain.setTargetAtTime(audio.muted ? 0 : Math.min(0.16, amount * 0.16), audio.ctx.currentTime, 0.05);
}

export function beep(audio, freq, dur, when = 0) {
  if (!audio.started || !audio.ctx) return;
  const t0 = audio.ctx.currentTime + when;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(audio.muted ? 0 : 0.22, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function countdownBeeps(audio) {
  beep(audio, 440, 0.16, 0);
  beep(audio, 440, 0.16, 1);
  beep(audio, 440, 0.16, 2);
  beep(audio, 880, 0.45, 3);
}

export function fanfare(audio) {
  if (!audio.started) return;
  const notes = [523, 659, 784, 1047, 784, 1047];
  notes.forEach((f, i) => beep(audio, f, 0.28, i * 0.14));
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master && audio.ctx) {
    audio.master.gain.setTargetAtTime(audio.muted ? 0 : 0.5, audio.ctx.currentTime, 0.02);
  }
  return audio.muted;
}
