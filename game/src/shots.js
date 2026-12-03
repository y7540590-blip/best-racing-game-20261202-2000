// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by an
// autopilot that chases a point ahead on the racing line, so the frame is what
// a short race really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { LOOP, pointAt } from './track.js';
import { EVENT_FINISH, PHASE_FINISHED, PHASE_RACING, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { clamp, wrapAngle } from './random.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 600;

/** Steer the player car toward a lookahead point, easing off for corners. */
function autopilot(world) {
  const car = world.player;
  const look = pointAt(car.s + 170);
  const targetAngle = Math.atan2(look.y - car.y, look.x - car.x);
  const diff = wrapAngle(targetAngle - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  const ahead = pointAt(car.s + 340);
  const turnAhead = Math.abs(wrapAngle(ahead.angle - car.angle));
  const throttle = car.speed < 520 * clamp(1 - turnAhead * 0.5, 0.45, 1) ? 1 : 0;
  const brake = car.speed > 520 * clamp(1 - turnAhead * 0.5, 0.45, 1) + 70;
  return { steer, throttle, brake };
}

/** Run the world forward `seconds` of racing with the autopilot driving. */
function runRace(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const drive = world.phase === PHASE_RACING ? autopilot(world) : { steer: 0, throttle: 0, brake: false };
    const events = stepWorld(world, drive, STEP);
    if (world.phase === PHASE_FINISHED || (events & EVENT_FINISH)) break;
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best lap to show.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'end') {
    // Title: the cars sit on the grid, the race not yet started.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) stepWorld(world, { steer: 0, throttle: 0, brake: false }, STEP);
    return { screen: SCREEN_TITLE, best: world.bestLapMs };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  runRace(world, limit);
  const over = world.phase === PHASE_FINISHED;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.bestLapMs };
}

/** How long the race has run, in seconds — the shot driver reports it. */
export function raceSeconds(world) {
  return world.raceTime;
}
