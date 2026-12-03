// NEON CIRCUIT — the entry point in the browser. A fixed-step loop drives the
// race, the renderer draws it, and ?shot=start|play|end renders one staged
// frame for screenshots instead of playing.

import { BEST_KEY, FIELD, STEP } from './config.js';
import { createWorld, EVENT_CHECKPOINT, EVENT_FINISH, EVENT_LAP, PHASE_FINISHED, PHASE_RACING, resetWorld, stepWorld } from './world.js';
import { attachInput, braking, clearEdges, input, steering, throttle } from './input.js';
import { beep, fanfare, isMuted, setMuted, unlockAudio, updateEngine } from './audio.js';
import { render, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const SEED = 1;
const world = createWorld(SEED);
world.bestLapMs = readBest();

let screen = SCREEN_TITLE;
let last = performance.now();
let accumulator = 0;
let countdownShown = null;
let lastCountdown = null;

function readBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw === null ? null : Number(raw);
  } catch {
    return null;
  }
}

function saveBest() {
  try {
    if (world.bestLapMs !== null) localStorage.setItem(BEST_KEY, String(world.bestLapMs));
  } catch {
    // Storage may be unavailable; the race still counts.
  }
}

/** Countdown number to show: 3, 2, 1, or 0 for GO. Null when not counting down. */
function countdownNumber() {
  if (screen !== SCREEN_PLAY) return null;
  if (world.phase !== 'countdown') return null;
  const n = Math.ceil(world.countdown);
  return n >= 1 && n <= 3 ? n : 0;
}

function setStatus(text) {
  if (status) status.textContent = text;
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();
attachInput(canvas);

function startRace() {
  resetWorld(world);
  world.bestLapMs = readBest();
  screen = SCREEN_PLAY;
  lastCountdown = null;
  setStatus('Race started. Three laps around the Neon Circuit.');
  unlockAudio();
}

function finishRace() {
  screen = SCREEN_OVER;
  saveBest();
  fanfare();
  setStatus('Race over. Press R or click to race again.');
}

/** One fixed step of play: read input, advance the race, play the sounds. */
function step(dt) {
  if (input.mutePressed) setMuted(!isMuted());

  if (screen === SCREEN_TITLE) {
    if (input.startPressed) startRace();
    clearEdges();
    return;
  }
  if (screen === SCREEN_PAUSE) {
    if (input.pausePressed) screen = SCREEN_PLAY;
    if (input.restartPressed) startRace();
    clearEdges();
    return;
  }
  if (screen === SCREEN_OVER) {
    if (input.restartPressed || input.startPressed) startRace();
    clearEdges();
    return;
  }

  // SCREEN_PLAY.
  if (input.pausePressed) {
    screen = SCREEN_PAUSE;
    clearEdges();
    return;
  }
  if (input.restartPressed) {
    startRace();
    clearEdges();
    return;
  }

  const carScreenX = FIELD.width / 2;
  const drive = {
    steer: steering(carScreenX),
    throttle: throttle(),
    brake: braking(),
  };
  const events = stepWorld(world, drive, dt);
  if (events & EVENT_CHECKPOINT) beep(880, 0.08);
  if (events & EVENT_LAP) beep(1174, 0.16);
  if (events & EVENT_FINISH) finishRace();
  if (world.phase === PHASE_FINISHED && screen === SCREEN_PLAY) finishRace();

  const n = countdownNumber();
  if (n !== null && n !== lastCountdown) {
    beep(n > 0 ? 440 : 880, n > 0 ? 0.12 : 0.3);
    lastCountdown = n;
  }
  updateEngine(
    Math.abs(world.player.speed) / 560,
    world.player.skidding ? 1 : 0,
    world.phase === PHASE_RACING,
  );
  clearEdges();
}

function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  accumulator += elapsed;
  while (accumulator >= STEP) {
    step(STEP);
    accumulator -= STEP;
  }
  const cd = screen === SCREEN_PLAY ? countdownNumber() : null;
  render(ctx, world, screen, cd);
  requestAnimationFrame(frame);
}

/** A staged screenshot: run the scene once, draw one frame, and stop. */
function runShot(name) {
  const staged = stageShot(name, world);
  screen = staged.screen;
  if (staged.best !== null && staged.best !== undefined) world.bestLapMs = staged.best;
  render(ctx, world, screen, null);
  document.title = `NEON CIRCUIT — shot ${name}`;
  window.__shotDone = true;
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  unlockAudio();
  runShot(shot);
} else {
  // A small read-only handle for automated play-testing (screen, lap, speed).
  window.__race = {
    screen: () => screen,
    phase: () => world.phase,
    lap: () => world.player.lap,
    speedKmh: () => Math.round(Math.abs(world.player.speed) * 0.62),
    raceTime: () => world.raceTime,
  };
  setStatus('Neon Circuit. Press Enter or click to race.');
  requestAnimationFrame(frame);
}
