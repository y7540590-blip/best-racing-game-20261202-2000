// NEON CIRCUIT — tuning numbers and colours in one place.
// The world is a fixed 2400x1600 circuit; the renderer follows the player's car
// with a camera, so no rule below depends on the window size.

export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Race length in laps. */
export const RACE_LAPS = 3;

/** How many rival cars share the grid. */
export const RIVALS = 3;

export const CAR = {
  /** Half-length and half-width of the car body, in pixels. */
  halfLength: 22,
  halfWidth: 11,
  /** Engine force, pixels per second squared. */
  accel: 460,
  brake: 700,
  reverseAccel: 300,
  /** Top speed on tarmac, pixels per second. */
  maxSpeed: 560,
  /** Top speed on grass. */
  maxOffSpeed: 230,
  /** Steering, radians per second at full lock. */
  steerRate: 2.9,
  /** How fast the velocity direction catches up with the heading (grip). */
  grip: 7.5,
  /** Extra drag on grass, per second. */
  offDrag: 1.6,
};

/** The track ribbon: half-width of the asphalt, and the curb band outside it. */
export const TRACK = {
  halfWidth: 62,
  curb: 10,
  /** Control points of the closed centreline loop (Catmull-Rom spline). */
  points: [
    [420, 320], [1150, 210], [1980, 300], [2140, 720],
    [1780, 920], [2020, 1220], [1480, 1410], [880, 1360],
    [470, 1200], [300, 780],
  ],
  /** Samples along the spline; more samples, smoother racing line. */
  samples: 720,
};

/** Checkpoint fractions of a lap a car must pass, in order, for the lap to count. */
export const CHECKPOINTS = [0.25, 0.5, 0.75];

/** Where the best lap time is kept between visits (this browser only). */
export const BEST_KEY = 'neon-circuit.best-lap-ms';

export const PALETTE = {
  grass: '#12291a',
  grassLight: '#16331f',
  asphalt: '#2b2f38',
  asphaltEdge: '#3a3f4b',
  curbRed: '#d8443c',
  curbWhite: '#e8e8e8',
  line: '#f2f2f2',
  panel: 'rgba(12, 16, 24, 0.78)',
  text: '#eef1f5',
  muted: '#9aa3b2',
  accent: '#ffb02e',
  player: '#ffcf3d',
  rivals: ['#37c8f0', '#ff5d7e', '#8aff6a'],
  tyre: '#101216',
  glow: '#37e0c8',
  finishDark: '#14161c',
  finishLight: '#f5f5f5',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Speed display: pixels per second times this gives kilometres per hour. */
export const KMH = 0.62;
