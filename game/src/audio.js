// audio.js — all sound is synthesised with WebAudio: an engine hum whose pitch
// follows speed, a skid hiss, and a countdown beep. No audio files, no network.
// The context is created on the first user gesture; until then it stays silent.
// One file, one job: sound.

export function makeAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    skidNoise: null,
    skidGain: null,
    muted: false,
    lastBeep: 0,
  };
}

export function ensureAudio(audio) {
  if (audio.ctx || audio.muted) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    audio.master = ctx.createGain();
    audio.master.gain.value = 0.35;
    audio.master.connect(ctx.destination);

    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 60;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 700;
    audio.engineOsc.connect(engineFilter);
    engineFilter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    audio.skidNoise = ctx.createBufferSource();
    audio.skidNoise.buffer = buffer;
    audio.skidNoise.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skidNoise.connect(skidFilter);
    skidFilter.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    audio.skidNoise.start();
  } catch {
    audio.ctx = null;
  }
}

export function updateAudio(audio, speedMs, topSpeed, drifting, racing) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  const rev = 55 + (Math.abs(speedMs) / topSpeed) * 165;
  audio.engineOsc.frequency.setTargetAtTime(rev, t, 0.05);
  audio.engineGain.gain.setTargetAtTime(racing ? 0.10 : 0.03, t, 0.1);
  audio.skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, t, 0.05);
}

export function beep(audio, high) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  if (t - audio.lastBeep < 0.08) return;
  audio.lastBeep = t;
  const osc = audio.ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = high ? 880 : 440;
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(0.25, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + 0.25);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.35;
  return audio.muted;
}
