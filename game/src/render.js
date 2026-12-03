// All drawing: the circuit, the cars, the HUD and the screens. The camera
// follows the player's car in a fixed 1280x720 logical frame, scaled to the
// window. Everything is drawn in code — no images, no network.

import { FIELD, FONT, KMH, PALETTE, RACE_LAPS, TRACK } from './config.js';
import { LOOP, pointAt } from './track.js';
import { ordinal, positionOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

/** Camera: world point at the centre of the screen, with a little lookahead. */
function cameraFor(world) {
  const p = world.player;
  const ahead = 90;
  return {
    x: p.x + Math.cos(p.angle) * ahead - FIELD.width / 2,
    y: p.y + Math.sin(p.angle) * ahead - FIELD.height / 2,
  };
}

/** The track ribbon as a path through the loop samples. */
function traceLoop(ctx, offset) {
  ctx.beginPath();
  for (let i = 0; i <= LOOP.pts.length; i += 1) {
    const p = LOOP.pts[i % LOOP.pts.length];
    const nx = -p.ty;
    const ny = p.tx;
    const x = p.x + nx * offset;
    const y = p.y + ny * offset;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawTrack(ctx, cam) {
  // Grass with a subtle checker of mown squares for speed sensation.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(cam.x - 40, cam.y - 40, FIELD.width + 80, FIELD.height + 80);
  ctx.fillStyle = PALETTE.grassLight;
  const cell = 160;
  const x0 = Math.floor((cam.x - 40) / cell) * cell;
  const y0 = Math.floor((cam.y - 40) / cell) * cell;
  for (let x = x0; x < cam.x + FIELD.width + 80; x += cell) {
    for (let y = y0; y < cam.y + FIELD.height + 80; y += cell) {
      if (((x / cell) + (y / cell)) % 2 === 0) ctx.fillRect(x, y, cell, cell);
    }
  }

  // Curbs: red and white dashes along both edges of the ribbon.
  const w = TRACK.halfWidth + TRACK.curb;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= LOOP.pts.length; i += 1) {
      const p = LOOP.pts[i % LOOP.pts.length];
      const nx = -p.ty * side;
      const ny = p.tx * side;
      const x = p.x + nx * w;
      const y = p.y + ny * w;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = PALETTE.curbRed;
    ctx.lineWidth = TRACK.curb * 2;
    ctx.setLineDash([26, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Asphalt, then a pale edge line and a dashed centre line.
  traceLoop(ctx, 0);
  ctx.fillStyle = PALETTE.asphalt;
  ctx.fill();
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(242, 242, 242, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([34, 30]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx);
}

/** The checkered start/finish band across the ribbon at s = 0. */
function drawStartLine(ctx) {
  const start = pointAt(0);
  const nx = -start.ty;
  const ny = start.tx;
  const half = TRACK.halfWidth;
  const rows = 2;
  const cols = 8;
  const cellW = (half * 2) / cols;
  const cellH = 14;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const dark = (r + c) % 2 === 0;
      ctx.fillStyle = dark ? PALETTE.finishDark : PALETTE.finishLight;
      const along = -cellH * rows + r * cellH;
      const across = -half + c * cellW;
      const cx = start.x + start.tx * along + nx * across;
      const cy = start.y + start.ty * along + ny * across;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start.angle);
      ctx.fillRect(0, 0, cellH, cellW);
      ctx.restore();
    }
  }
}

/** One car: a sleek body with a nose, cockpit, spoiler and headlights. */
function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Soft shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.colour;
  ctx.beginPath();
  ctx.roundRect(-22, -11, 44, 22, 7);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(8, -6, 12, 12);
  ctx.fillStyle = '#10141c';
  ctx.beginPath();
  ctx.roundRect(-6, -7, 12, 14, 4);
  ctx.fill();
  // Rear spoiler.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(-24, -13, 5, 26);
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(20, -9, 3, 4);
  ctx.fillRect(20, 5, 3, 4);
  // Wheels.
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(-15, -13, 9, 4);
  ctx.fillRect(-15, 9, 9, 4);
  ctx.fillRect(9, -13, 9, 4);
  ctx.fillRect(9, 9, 9, 4);
  ctx.restore();
}

function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function drawHud(ctx, world, screen) {
  const p = world.player;
  const place = positionOf(world, p);
  ctx.textBaseline = 'alphabetic';

  // Top-left panel: lap and position.
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(18, 16, 250, 84, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 30px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(p.lap, RACE_LAPS)}/${RACE_LAPS}`, 34, 52);
  ctx.fillStyle = place === 1 ? PALETTE.accent : PALETTE.text;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(ordinal(place), 34, 86);

  // Top-right panel: speed and race time.
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(FIELD.width - 268, 16, 250, 84, 10);
  ctx.fill();
  const kmh = Math.round(Math.abs(p.speed) * KMH);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 34px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${kmh}`, FIELD.width - 88, 54);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('km/h', FIELD.width - 34, 54);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(formatTime(Math.round(world.raceTime * 1000)), FIELD.width - 34, 86);

  // Bottom-left: best lap.
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(18, FIELD.height - 58, 250, 40, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 16px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`BEST LAP  ${formatTime(world.bestLapMs)}`, 34, FIELD.height - 32);

  drawMinimap(ctx, world);
}

/** The whole circuit, shrunk, with a dot per car. */
function drawMinimap(ctx, world) {
  const scale = 0.085;
  const w = 2400 * scale;
  const h = 1600 * scale;
  const ox = FIELD.width - w - 18;
  const oy = FIELD.height - h - 18;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(ox - 10, oy - 10, w + 20, h + 20, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(238, 241, 245, 0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = 0; i <= LOOP.pts.length; i += 1) {
    const p = LOOP.pts[i % LOOP.pts.length];
    const x = ox + p.x * scale;
    const y = oy + p.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function panel(ctx, title, lines, accent) {
  const w = 720;
  const h = 116 + lines.length * 34;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2 - 20;
  ctx.fillStyle = 'rgba(8, 10, 16, 0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = accent || PALETTE.glow;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(title, FIELD.width / 2, y + 64);
  ctx.font = `600 19px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, y + 110 + i * 34));
}

/** Draw one frame of the world plus the overlay for `screen`. */
export function render(ctx, world, screen, countdownNumber) {
  const cam = cameraFor(world);
  ctx.save();
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  ctx.translate(-cam.x, -cam.y);
  drawTrack(ctx, cam);
  // Fading skid marks.
  for (const mark of world.skids) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, mark.life) * 0.55;
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.fillStyle = PALETTE.tyre;
    ctx.fillRect(-14, -11, 28, 3);
    ctx.fillRect(-14, 8, 28, 3);
    ctx.restore();
  }
  for (const car of world.cars) drawCar(ctx, car);
  ctx.restore();

  drawHud(ctx, world, screen);

  if (screen === SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(6, 8, 14, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(ctx, 'NEON CIRCUIT', [
      '3 laps around the night circuit — beat 3 rivals to the flag.',
      'W / ↑ accelerate · S / ↓ brake · A D / ← → steer · mouse steers too',
      'Hold the mouse button to accelerate.  P pause · R restart · M mute',
      'Press Enter or click to race',
    ], PALETTE.glow);
  } else if (screen === SCREEN_PAUSE) {
    ctx.fillStyle = 'rgba(6, 8, 14, 0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(ctx, 'PAUSED', ['Press P to keep racing', 'R restarts the race'], PALETTE.muted);
  } else if (screen === SCREEN_OVER) {
    const p = world.player;
    const place = positionOf(world, p);
    const lines = [
      `You finished ${ordinal(place)} — total ${formatTime(Math.round(p.totalTime * 1000))}`,
      `Best lap ${formatTime(world.bestLapMs)}`,
      'Press R or click to race again',
    ];
    panel(ctx, place === 1 ? 'YOU WIN!' : 'RACE OVER', lines, place === 1 ? PALETTE.accent : PALETTE.muted);
  } else if (countdownNumber !== null && countdownNumber !== undefined) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 120px ${FONT}`;
    ctx.fillText(countdownNumber > 0 ? String(countdownNumber) : 'GO!', FIELD.width / 2, FIELD.height / 2 + 40);
  }
}
