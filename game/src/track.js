// The circuit: a closed Catmull-Rom spline through the control points in config,
// sampled into a dense polyline. Every point on the loop knows its distance along
// the lap, its tangent, and its normal, so cars, the renderer and the lap logic
// all share one definition of "where the track is".

import { TRACK } from './config.js';
import { clamp } from './random.js';

/** One Catmull-Rom segment between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed loop into evenly counted points with tangents and distances. */
function buildLoop(points, samples) {
  const count = points.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    const per = Math.max(1, Math.floor(samples / count));
    for (let j = 0; j < per; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  // Cumulative distance along the loop, and a tangent per sample.
  const dist = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = dist[raw.length];
  const pts = raw.map((p, i) => {
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - p[0];
    const dy = next[1] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    return { x: p[0], y: p[1], tx: dx / len, ty: dy / len, s: dist[i] };
  });
  return { pts, length };
}

export const LOOP = buildLoop(TRACK.points, TRACK.samples);

/** Distance along the loop of the nearest sample to (x, y), plus lateral offset. */
export function nearestOnTrack(x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < LOOP.pts.length; i += 1) {
    const p = LOOP.pts[i];
    const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = LOOP.pts[best];
  // Lateral offset: positive to the left of the driving direction.
  const nx = -p.ty;
  const ny = p.tx;
  const lateral = (x - p.x) * nx + (y - p.y) * ny;
  return { index: best, s: p.s, dist: Math.sqrt(bestD2), lateral, point: p };
}

/** The loop point a given distance `s` along the lap (wraps around the finish). */
export function pointAt(s) {
  const wrapped = ((s % LOOP.length) + LOOP.length) % LOOP.length;
  // Binary search the cumulative distances.
  let lo = 0;
  let hi = LOOP.pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (LOOP.pts[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = LOOP.pts[lo];
  const b = LOOP.pts[(lo + 1) % LOOP.pts.length];
  const span = (b.s - a.s + LOOP.length) % LOOP.length || 1;
  const t = clamp((wrapped - a.s) / span, 0, 1);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx,
    ty: a.ty,
    angle: Math.atan2(a.ty, a.tx),
  };
}

/** Heading of the track at distance `s` along the lap, in radians. */
export function angleAt(s) {
  return pointAt(s).angle;
}

/** A grid slot behind the start line: `row` back, `side` -1 (left) or 1 (right). */
export function gridSlot(row, side) {
  const start = pointAt(0);
  const back = -46 - row * 64;
  const across = side * 30;
  const nx = -start.ty;
  const ny = start.tx;
  return {
    x: start.x + start.tx * back + nx * across,
    y: start.y + start.ty * back + ny * across,
    angle: start.angle,
  };
}
