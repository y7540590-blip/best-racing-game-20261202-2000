// Synthesised sound: no audio files. A sawtooth engine whose pitch follows the
// player's speed, filtered noise for tyre skids, and short beeps for the
// countdown, checkpoints and the finish. Everything starts on the first user
// gesture, and M mutes it all.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let engineFilter = null;
let skidSource = null;
let skidGain = null;
let muted = false;

function ensureContext() {
  if (ctx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 900;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(master);
  engineOsc.start();

  // Looping white noise for skids, silent until a car slides.
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  skidSource = ctx.createBufferSource();
  skidSource.buffer = buffer;
  skidSource.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 900;
  band.Q.value = 0.8;
  skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  skidSource.connect(band);
  band.connect(skidGain);
  skidGain.connect(master);
  skidSource.start();
}

/** Unlock audio from a user gesture; safe to call repeatedly. */
export function unlockAudio() {
  ensureContext();
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() {
  return muted;
}

/** Engine note and volume follow the player's speed; `amount` is 0..1 skid. */
export function updateEngine(speedRatio, skidAmount, racing) {
  if (!ctx || !engineOsc) return;
  const target = racing ? 0.05 + speedRatio * 0.06 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  engineOsc.frequency.setTargetAtTime(58 + speedRatio * 190, ctx.currentTime, 0.08);
  skidGain.gain.setTargetAtTime(skidAmount * 0.12, ctx.currentTime, 0.05);
}

/** A short sine beep at `freq` hertz, lasting `seconds`. */
export function beep(freq, seconds, when = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.22, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

/** The finish fanfare: four rising notes. */
export function fanfare() {
  [523, 659, 784, 1047].forEach((freq, i) => beep(freq, 0.28, i * 0.13));
}
