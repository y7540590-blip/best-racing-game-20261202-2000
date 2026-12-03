// The race itself: car physics, rival AI, lap counting and race state.
// A car is a point with a heading and a velocity; the track is a ribbon, and
// the race is won by total progress along it. Cars off the asphalt lose speed,
// and the edge of the ribbon pushes them back in.

import { CAR, CHECKPOINTS, RACE_LAPS, RIVALS, STEP, TRACK } from './config.js';
import { LOOP, angleAt, gridSlot, nearestOnTrack, pointAt } from './track.js';
import { clamp, wrapAngle } from './random.js';

export const EVENT_CHECKPOINT = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_OFFTRACK = 8;

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

function makeCar(colour, isPlayer) {
  return {
    colour,
    isPlayer,
    x: 0,
    y: 0,
    angle: 0,
    /** Velocity along the heading. */
    speed: 0,
    /** Velocity across the heading (drift). */
    lateral: 0,
    /** Lap progress: lap * length + s, unwrapped. */
    progress: 0,
    lap: 1,
    checkpoints: 0,
    /** Distance along the current lap, 0..length. */
    s: 0,
    offTrack: false,
    skidding: false,
    lapStart: 0,
    lapTimes: [],
    totalTime: 0,
    finished: false,
    /** Rival skill: target speed factor and corner caution. */
    skill: 1,
    caution: 1,
  };
}

export function createWorld(seed) {
  const world = {
    seed,
    time: 0,
    phase: PHASE_COUNTDOWN,
    countdown: 3.6,
    cars: [],
    player: null,
    skids: [],
    /** Best lap time in milliseconds, or null. */
    bestLapMs: null,
    winner: null,
    /** Seconds since the race started, for the race clock. */
    raceTime: 0,
  };
  const colours = ['#ffcf3d', '#37c8f0', '#ff5d7e', '#8aff6a'];
  for (let i = 0; i < RIVALS + 1; i += 1) {
    const car = makeCar(colours[i], i === 0);
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const slot = gridSlot(row, side);
    car.x = slot.x;
    car.y = slot.y;
    car.angle = slot.angle;
    // Rivals vary: one is quick but cautious in corners, one is steady.
    car.skill = 0.94 + (i % 3) * 0.03;
    car.caution = 0.9 + (i % 3) * 0.12;
    world.cars.push(car);
  }
  world.player = world.cars[0];
  return world;
}

/** Reset every car to the grid and restart the race clock. */
export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  Object.assign(world, fresh);
  world.cars = fresh.cars;
  world.player = fresh.player;
}

/** One physics step for a car: throttle, steering, grip, grass and the edge. */
function stepCar(world, car, steer, throttle, brake, dt) {
  const near = nearestOnTrack(car.x, car.y);
  car.offTrack = near.dist > TRACK.halfWidth;
  const top = car.offTrack ? CAR.maxOffSpeed : CAR.maxSpeed;
  if (throttle > 0) car.speed += CAR.accel * throttle * dt;
  if (brake) {
    car.speed -= (car.speed > 0 ? CAR.brake : CAR.reverseAccel) * dt;
    if (car.speed < -140) car.speed = -140;
  }
  // Drag: stronger on grass, and a speed cap that eases the car back down.
  const drag = car.offTrack ? CAR.offDrag : 0.35;
  car.speed -= car.speed * drag * dt;
  if (car.speed > top) car.speed = Math.max(top, car.speed - 600 * dt);
  if (car.speed < 0 && !brake) car.speed = Math.min(0, car.speed + 300 * dt);

  // Steering bites harder the faster the car goes, up to a point.
  const steerAuthority = clamp(Math.abs(car.speed) / 220, 0, 1);
  const turn = steer * CAR.steerRate * steerAuthority * (car.speed >= 0 ? 1 : -1);
  car.angle += turn * dt;

  // Velocity splits into forward and lateral; grip pulls the lateral part back.
  const vx = Math.cos(car.angle) * car.speed - Math.sin(car.angle) * car.lateral;
  const vy = Math.sin(car.angle) * car.speed + Math.cos(car.angle) * car.lateral;
  car.lateral *= Math.max(0, 1 - CAR.grip * dt);
  car.x += vx * dt;
  car.y += vy * dt;

  // Skid when the car slides sideways at speed.
  const slip = Math.abs(car.lateral);
  car.skidding = slip > 60 && Math.abs(car.speed) > 180;
  if (car.skidding && world.skids.length < 240) {
    world.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
  }
  for (const mark of world.skids) mark.life -= dt * 0.25;
  world.skids = world.skids.filter((m) => m.life > 0);

  // The ribbon's edge: push the car back inside and scrub speed.
  const after = nearestOnTrack(car.x, car.y);
  const limit = TRACK.halfWidth + TRACK.curb - CAR.halfWidth;
  if (after.dist > limit) {
    const p = after.point;
    const nx = -p.ty;
    const ny = p.tx;
    const sign = after.lateral >= 0 ? 1 : -1;
    const over = after.dist - limit;
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    car.speed *= 0.94;
    car.lateral *= 0.5;
  }

  // Lap progress: nearest distance along the loop, unwrapped forward.
  const prev = car.s;
  car.s = after.s;
  let delta = car.s - prev;
  if (delta < -LOOP.length / 2) delta += LOOP.length;
  if (delta > LOOP.length / 2) delta -= LOOP.length;
  car.progress += delta;
  return delta;
}

/** Checkpoint and lap bookkeeping; returns event flags for the step. */
function lapStep(world, car, dt) {
  let events = 0;
  // Before the first crossing of the start line the car sits behind it with
  // negative progress; no checkpoint can be passed there.
  if (car.progress < 0) return events;
  const lapS = ((car.progress % LOOP.length) + LOOP.length) % LOOP.length;
  const frac = lapS / LOOP.length;
  const next = CHECKPOINTS[car.checkpoints];
  if (next !== undefined && frac >= next) {
    car.checkpoints += 1;
    if (car.isPlayer) events |= EVENT_CHECKPOINT;
  }
  const lapCount = Math.floor(car.progress / LOOP.length) + 1;
  if (lapCount > car.lap && car.checkpoints >= CHECKPOINTS.length) {
    const lapMs = Math.round((world.raceTime - car.lapStart) * 1000);
    car.lapTimes.push(lapMs);
    if (car.isPlayer && (world.bestLapMs === null || lapMs < world.bestLapMs)) {
      world.bestLapMs = lapMs;
    }
    car.lap = lapCount;
    car.checkpoints = 0;
    car.lapStart = world.raceTime;
    if (car.isPlayer) events |= EVENT_LAP;
    if (car.lap > RACE_LAPS && !car.finished) {
      car.finished = true;
      car.totalTime = world.raceTime;
      if (!world.winner) world.winner = car;
      if (car.isPlayer) events |= EVENT_FINISH;
    }
  }
  return events;
}

/** Rival autopilot: chase a point ahead on the racing line, ease off for corners. */
function rivalDrive(world, car, dt) {
  const look = pointAt(car.s + 150);
  const targetAngle = Math.atan2(look.y - car.y, look.x - car.x);
  const diff = wrapAngle(targetAngle - car.angle);
  const steer = clamp(diff * 2.2, -1, 1);
  // Corner speed: the sharper the turn ahead, the slower the target.
  const ahead = pointAt(car.s + 320);
  const turnAhead = Math.abs(wrapAngle(ahead.angle - car.angle));
  const cornerSpeed = CAR.maxSpeed * clamp(1 - turnAhead * 0.55, 0.42, 1);
  let target = cornerSpeed * car.skill * car.caution;
  // Rubber band: a rival behind the player hurries, one ahead eases off.
  const gap = world.player.progress - car.progress;
  if (gap > 260) target *= 1.06;
  if (gap < -260) target *= 0.96;
  const throttle = car.speed < target ? 1 : 0;
  const brake = car.speed > target + 60;
  return { steer, throttle, brake };
}

/** Advance the race one fixed step. `drive` is { steer, throttle, brake } for the player. */
export function stepWorld(world, drive, dt) {
  world.time += dt;
  if (world.phase === PHASE_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.phase = PHASE_RACING;
      world.raceTime = 0;
      for (const car of world.cars) car.lapStart = 0;
    }
    return 0;
  }
  if (world.phase !== PHASE_RACING) return 0;
  world.raceTime += dt;
  let events = 0;
  for (const car of world.cars) {
    if (car.finished) continue;
    const input = car.isPlayer
      ? drive
      : rivalDrive(world, car, dt);
    stepCar(world, car, input.steer, input.throttle, input.brake, dt);
    events |= lapStep(world, car, dt);
  }
  if (world.player.finished || world.cars.every((c) => c.finished)) {
    world.phase = PHASE_FINISHED;
    // The flag is out: every car rolls to a stop.
    for (const car of world.cars) {
      car.speed = 0;
      car.lateral = 0;
    }
  }
  return events;
}

/** Race position of a car: 1 is leading, by total progress. */
export function positionOf(world, car) {
  let place = 1;
  for (const other of world.cars) {
    if (other !== car && other.progress > car.progress) place += 1;
  }
  return place;
}

/** Ordinal text for a position: 1st, 2nd, 3rd, 4th. */
export function ordinal(place) {
  return place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : `${place}th`;
}
