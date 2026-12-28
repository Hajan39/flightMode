// Pure mini-golf physics and scoring — no React imports, deterministic for a
// given hole, shot and time step.
//
// Units: the field is 1 wide and FIELD_H tall, y grows downwards, seconds.

export const FIELD_W = 1;
export const FIELD_H = 1.5;
export const BALL_R = 0.024;
export const HOLE_R = 0.043;
/** The green dips towards the hole within this distance of its centre. */
export const SLOPE_R = 0.11;
/** Pull of the dip; more than FRICTION, so no ball can rest on it. */
const SLOPE_PULL = 1.1;
/** Half thickness of every wall. */
export const WALL_R = 0.014;
/** Simulation step; the game and the tests use the same one. */
export const STEP_S = 1 / 240;

const FRICTION = 0.6;
const SAND_FRICTION = 3;
const ICE_FRICTION = 0.12;
const WALL_BOUNCE = 0.78;
const MIN_BUMPER_SPEED = 0.95;
export const MAX_SPEED = 1.9;
/** Faster than this the ball rolls over the hole. */
const CAPTURE_SPEED = 1.25;
const STOP_SPEED = 0.012;
/** A ball that keeps rolling (wind against a wall) is stopped after this. */
const MAX_ROLL_S = 14;

type Rect = readonly [x: number, y: number, w: number, h: number];
type Segment = readonly [x1: number, y1: number, x2: number, y2: number];

export interface Hole {
  /** Round bumpers that kick the ball away. */
  bumpers?: readonly (readonly [x: number, y: number, r: number])[];
  hole: readonly [x: number, y: number];
  ice?: readonly Rect[];
  par: number;
  /** Pairs of tunnel mouths: a ball entering one leaves the other. */
  portals?: readonly {
    a: readonly [x: number, y: number];
    b: readonly [x: number, y: number];
  }[];
  sand?: readonly Rect[];
  /** Walls that slide back and forth along their own direction. */
  sliders?: readonly { move: number; period: number; wall: Segment }[];
  /** Propellers: a bar of length `len` turning around its centre. */
  spinners?: readonly { len: number; speed: number; x: number; y: number }[];
  start: readonly [x: number, y: number];
  walls?: readonly Segment[];
  water?: readonly Rect[];
  /** Air vents that push the ball. */
  wind?: readonly { ax: number; ay: number; rect: Rect }[];
}

export const PORTAL_R = 0.045;

export interface GolfState {
  moving: boolean;
  /** Tunnel mouths are ignored until the ball has left them. */
  portalLock: boolean;
  /** Where the current shot was played from (water sends the ball back). */
  restX: number;
  restY: number;
  rollS: number;
  strokes: number;
  sunk: boolean;
  /** Hole clock in seconds: drives propellers and gates. */
  t: number;
  vx: number;
  vy: number;
  x: number;
  y: number;
}

export type GolfEvent = "bounce" | "portal" | "sunk" | "water";

export function newState(hole: Hole): GolfState {
  const [x, y] = hole.start;
  return {
    moving: false,
    portalLock: false,
    restX: x,
    restY: y,
    rollS: 0,
    strokes: 0,
    sunk: false,
    t: 0,
    vx: 0,
    vy: 0,
    x,
    y,
  };
}

const inRect = (x: number, y: number, [rx, ry, rw, rh]: Rect) =>
  x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;

/** The bar of a propeller at time `t`. */
export function spinnerSegment(
  s: { len: number; speed: number; x: number; y: number },
  t: number
): Segment {
  const a = s.speed * t;
  const dx = (Math.cos(a) * s.len) / 2;
  const dy = (Math.sin(a) * s.len) / 2;
  return [s.x - dx, s.y - dy, s.x + dx, s.y + dy];
}

/** A sliding gate at time `t`: 0 → `move` → 0 over one period. */
export function sliderSegment(
  s: { move: number; period: number; wall: Segment },
  t: number
): Segment {
  const [x1, y1, x2, y2] = s.wall;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const shift = (s.move * (1 - Math.cos((2 * Math.PI * t) / s.period))) / 2;
  const dx = ((x2 - x1) / len) * shift;
  const dy = ((y2 - y1) / len) * shift;
  return [x1 + dx, y1 + dy, x2 + dx, y2 + dy];
}

/** Pushes the ball off a round-ended bar and reflects it; true on contact. */
function hitSegment(
  s: GolfState,
  [x1, y1, x2, y2]: Segment,
  /** Velocity of the bar at a point (moving obstacles). */
  velocityAt?: (x: number, y: number) => readonly [number, number]
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const k =
    len2 === 0
      ? 0
      : Math.max(0, Math.min(1, ((s.x - x1) * dx + (s.y - y1) * dy) / len2));
  const px = x1 + k * dx;
  const py = y1 + k * dy;
  const nx = s.x - px;
  const ny = s.y - py;
  const dist = Math.hypot(nx, ny);
  const reach = BALL_R + WALL_R;
  if (dist >= reach || dist === 0) {
    return false;
  }
  const ux = nx / dist;
  const uy = ny / dist;
  s.x = px + ux * reach;
  s.y = py + uy * reach;
  const [bx, by] = velocityAt ? velocityAt(px, py) : [0, 0];
  const into = (s.vx - bx) * ux + (s.vy - by) * uy;
  if (into < 0) {
    s.vx -= (1 + WALL_BOUNCE) * into * ux;
    s.vy -= (1 + WALL_BOUNCE) * into * uy;
  }
  return into < -0.02;
}

function hitBorder(s: GolfState): boolean {
  let hit = false;
  if (s.x < BALL_R || s.x > FIELD_W - BALL_R) {
    s.x = Math.max(BALL_R, Math.min(FIELD_W - BALL_R, s.x));
    s.vx = Math.abs(s.vx) * WALL_BOUNCE * (s.x < FIELD_W / 2 ? 1 : -1);
    hit = true;
  }
  if (s.y < BALL_R || s.y > FIELD_H - BALL_R) {
    s.y = Math.max(BALL_R, Math.min(FIELD_H - BALL_R, s.y));
    s.vy = Math.abs(s.vy) * WALL_BOUNCE * (s.y < FIELD_H / 2 ? 1 : -1);
    hit = true;
  }
  return hit;
}

function hitMovers(hole: Hole, s: GolfState): boolean {
  let hit = false;
  for (const sp of hole.spinners ?? []) {
    hit =
      hitSegment(s, spinnerSegment(sp, s.t), (x, y) => [
        -(y - sp.y) * sp.speed,
        (x - sp.x) * sp.speed,
      ]) || hit;
  }
  for (const sl of hole.sliders ?? []) {
    const at = sliderSegment(sl, s.t);
    const next = sliderSegment(sl, s.t + STEP_S);
    const v = [(next[0] - at[0]) / STEP_S, (next[1] - at[1]) / STEP_S] as const;
    hit = hitSegment(s, at, () => v) || hit;
  }
  return hit;
}

function hitBumpers(hole: Hole, s: GolfState): boolean {
  let hit = false;
  for (const [bx, by, r] of hole.bumpers ?? []) {
    const nx = s.x - bx;
    const ny = s.y - by;
    const dist = Math.hypot(nx, ny);
    if (dist >= r + BALL_R || dist === 0) {
      continue;
    }
    const ux = nx / dist;
    const uy = ny / dist;
    s.x = bx + ux * (r + BALL_R);
    s.y = by + uy * (r + BALL_R);
    const into = s.vx * ux + s.vy * uy;
    if (into < 0) {
      s.vx -= 2 * into * ux;
      s.vy -= 2 * into * uy;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > 0.05 && speed < MIN_BUMPER_SPEED) {
        s.vx *= MIN_BUMPER_SPEED / speed;
        s.vy *= MIN_BUMPER_SPEED / speed;
      }
    }
    hit = true;
  }
  return hit;
}

/** Tunnels; true when the ball was moved. */
function throughPortal(hole: Hole, s: GolfState): boolean {
  let near = false;
  for (const { a, b } of hole.portals ?? []) {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      if (Math.hypot(s.x - from[0], s.y - from[1]) < PORTAL_R) {
        near = true;
        if (!s.portalLock) {
          [s.x, s.y] = to;
          s.portalLock = true;
          return true;
        }
      }
    }
  }
  if (!near) {
    s.portalLock = false;
  }
  return false;
}

const onSlope = ({ hole: [hx, hy] }: Hole, s: GolfState) =>
  Math.hypot(s.x - hx, s.y - hy) < SLOPE_R;

function groundFriction(hole: Hole, s: GolfState): number {
  // The dip is mown short even where it reaches into sand or ice.
  if (onSlope(hole, s)) {
    return FRICTION;
  }
  if (hole.sand?.some((r) => inRect(s.x, s.y, r))) {
    return SAND_FRICTION;
  }
  return hole.ice?.some((r) => inRect(s.x, s.y, r)) ? ICE_FRICTION : FRICTION;
}

/** Wind, slope, friction and movement of one step; stops a slow ball. */
function roll(hole: Hole, s: GolfState): void {
  let windy = false;
  for (const w of hole.wind ?? []) {
    if (inRect(s.x, s.y, w.rect)) {
      windy = true;
      s.vx += w.ax * STEP_S;
      s.vy += w.ay * STEP_S;
    }
  }
  const slope = onSlope(hole, s);
  if (slope) {
    const dx = hole.hole[0] - s.x;
    const dy = hole.hole[1] - s.y;
    const pull = (SLOPE_PULL * STEP_S) / (Math.hypot(dx, dy) || 1);
    s.vx += dx * pull;
    s.vy += dy * pull;
  }
  const speed = Math.hypot(s.vx, s.vy);
  const next = Math.max(0, speed - groundFriction(hole, s) * STEP_S);
  s.rollS += STEP_S;
  if ((next < STOP_SPEED && !(windy || slope)) || s.rollS > MAX_ROLL_S) {
    s.vx = 0;
    s.vy = 0;
    s.moving = false;
    return;
  }
  if (speed > 0) {
    s.vx *= next / speed;
    s.vy *= next / speed;
  }
  s.x += s.vx * STEP_S;
  s.y += s.vy * STEP_S;
}

/** One STEP_S of the hole. Mutates `s` (callers pass their own copy). */
function tick(hole: Hole, s: GolfState, events: GolfEvent[]): void {
  s.t += STEP_S;
  if (s.sunk) {
    return;
  }
  if (!s.moving) {
    // A resting ball can still be swept away by a propeller or a gate.
    if (hitMovers(hole, s)) {
      s.moving = true;
      s.rollS = 0;
    }
    return;
  }
  roll(hole, s);
  let hit = hitBorder(s);
  for (const wall of hole.walls ?? []) {
    hit = hitSegment(s, wall) || hit;
  }
  hit = hitBumpers(hole, s) || hit;
  hit = hitMovers(hole, s) || hit;
  hitBorder(s);
  if (hit) {
    events.push("bounce");
  }
  if (throughPortal(hole, s)) {
    events.push("portal");
  }
  if (hole.water?.some((r) => inRect(s.x, s.y, r))) {
    s.x = s.restX;
    s.y = s.restY;
    s.vx = 0;
    s.vy = 0;
    s.moving = false;
    s.strokes += 1;
    events.push("water");
    return;
  }
  const [hx, hy] = hole.hole;
  if (
    Math.hypot(s.x - hx, s.y - hy) < HOLE_R &&
    Math.hypot(s.vx, s.vy) < CAPTURE_SPEED
  ) {
    s.x = hx;
    s.y = hy;
    s.vx = 0;
    s.vy = 0;
    s.moving = false;
    s.sunk = true;
    events.push("sunk");
  }
}

/** Advances the hole by `steps` simulation steps. */
export function advance(
  hole: Hole,
  state: GolfState,
  steps: number
): { events: GolfEvent[]; state: GolfState } {
  const next = { ...state };
  const events: GolfEvent[] = [];
  for (let i = 0; i < steps; i += 1) {
    tick(hole, next, events);
  }
  return { events, state: next };
}

/** Plays a shot: `angle` in radians, `power` 0–1. */
export function shoot(
  state: GolfState,
  angle: number,
  power: number
): GolfState {
  if (state.moving || state.sunk) {
    return state;
  }
  const speed = MAX_SPEED * Math.max(0.05, Math.min(1, power));
  return {
    ...state,
    moving: true,
    restX: state.x,
    restY: state.y,
    rollS: 0,
    strokes: state.strokes + 1,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

/** Dots of the aiming line: the first part of the roll, bounces included. */
export function previewPath(
  hole: Hole,
  state: GolfState,
  angle: number,
  power: number
): { x: number; y: number }[] {
  const dots: { x: number; y: number }[] = [];
  let s = shoot(state, angle, power);
  for (let i = 0; i < 9 && s.moving; i += 1) {
    s = advance(hole, s, 12).state;
    dots.push({ x: s.x, y: s.y });
  }
  return dots;
}

export const hasMovers = (hole: Hole) =>
  Boolean(hole.spinners?.length || hole.sliders?.length);

/* ---------------------------------------------------------------- scoring */

export function starsFor(strokes: number, par: number): number {
  if (strokes <= par) {
    return 3;
  }
  return strokes === par + 1 ? 2 : 1;
}

/** 300 for a hole in one, 100 for par, 50 per stroke either way, 10 at least. */
export function scoreFor(strokes: number, par: number): number {
  return strokes === 1 ? 300 : Math.max(10, 100 + (par - strokes) * 50);
}

/* ------------------------------------------------------------- daily hole */

/**
 * A generated hole: two walls with a gap and a few obstacles in between. The
 * gaps are always wide and obstacles keep clear of them, the tee and the
 * hole, so every seed can be played. Only + - * / on `rng`: every phone gets
 * exactly the same hole.
 */
export function generateHole(rng: () => number): Hole {
  const between = (a: number, b: number) =>
    Math.round((a + (b - a) * rng()) * 1000) / 1000;
  const start = [between(0.15, 0.85), 1.38] as const;
  const hole = [between(0.12, 0.88), between(0.1, 0.2)] as const;
  const walls: Segment[] = [];
  const spinners: { len: number; speed: number; x: number; y: number }[] = [];
  const gapW = 0.26;
  const wallYs = [between(0.96, 1.06), between(0.46, 0.56)];
  for (const y of wallYs) {
    const gap = between(0.04, 1 - gapW - 0.04);
    walls.push([0, y, gap, y], [gap + gapW, y, 1, y]);
  }
  // One feature in the middle room and one in front of the hole.
  const midY = (wallYs[0] + wallYs[1]) / 2;
  const middle = Math.floor(rng() * 4);
  const x = between(0.25, 0.75);
  const top = Math.floor(rng() * 3);
  const w = between(0.2, 0.4);
  const patch: Rect = [between(0.02, 0.98 - w), 0.27, w, 0.09];
  const out: Hole = {
    bumpers: middle === 0 ? [[x, midY, between(0.045, 0.075)]] : ([] as const),
    hole,
    ice: top === 1 ? [patch] : [],
    par: 3,
    sand: top === 0 ? [patch] : [],
    spinners,
    start,
    walls,
    wind:
      middle === 1
        ? [{ ax: between(-0.5, 0.5), ay: 0, rect: [0, midY - 0.1, 1, 0.2] }]
        : [],
  };
  if (middle === 2) {
    spinners.push({ len: 0.3, speed: between(1.2, 2.2), x, y: midY });
  }
  if (middle === 3) {
    const tilt = between(-0.07, 0.07);
    walls.push([x - 0.12, midY - tilt, x + 0.12, midY + tilt]);
  }
  return out;
}
