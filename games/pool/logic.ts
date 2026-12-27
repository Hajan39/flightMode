// Nine-ball pocket billiards: physics, scoring and the computer opponent — no
// React imports, deterministic for a given table and shot.
//
// Units: the table is 1 wide and TABLE_H long, y grows downwards, seconds.
import type { BotLevel } from "@/utils/boardSearch";

export const TABLE_W = 1;
export const TABLE_H = 1.7;
export const BALL_R = 0.032;
export const POCKET_R = 0.062;
export const STEP_S = 1 / 240;
export const MAX_SPEED = 3.8;
export const TARGET_COUNT = 9;
/** Balls needed to win a match for two. */
export const WIN_COUNT = 5;

const FRICTION = 0.4;
const CUSHION = 0.82;
const BALL_BOUNCE = 0.96;
const STOP_SPEED = 0.015;

export const POCKETS: readonly (readonly [number, number])[] = [
  [0.012, 0.012],
  [0.988, 0.012],
  [-0.004, TABLE_H / 2],
  [1.004, TABLE_H / 2],
  [0.012, TABLE_H - 0.012],
  [0.988, TABLE_H - 0.012],
];
const HEAD: readonly [number, number] = [0.5, TABLE_H * 0.76];

export interface Ball {
  potted: boolean;
  vx: number;
  vy: number;
  x: number;
  y: number;
}

/** Ball 0 is the white cue ball, 1–9 are the targets. */
export type Table = readonly Ball[];

export interface PoolEvents {
  /** Loudest ball contact of the step (relative speed). */
  hit: number;
  /** Balls that fell, 0 = the cue ball. */
  potted: number[];
}

const ball = (x: number, y: number): Ball => ({
  potted: false,
  vx: 0,
  vy: 0,
  x,
  y,
});

/** Diamond rack; `random` loosens it a little so no two breaks are equal. */
export function newTable(random: () => number = Math.random): Table {
  const gap = BALL_R * 2 + 0.004;
  const rows = [1, 2, 3, 2, 1];
  const targets = rows.flatMap((count, row) =>
    Array.from({ length: count }, (_, i) =>
      ball(
        0.5 + (i - (count - 1) / 2) * gap + (random() - 0.5) * 0.006,
        TABLE_H * 0.36 - row * gap * 0.88 + (random() - 0.5) * 0.006
      )
    )
  );
  return [ball(...HEAD), ...targets];
}

export const isMoving = (table: Table) =>
  table.some((b) => !b.potted && (b.vx !== 0 || b.vy !== 0));

export const ballsLeft = (table: Table) =>
  table.slice(1).filter((b) => !b.potted).length;

export function shoot(table: Table, angle: number, power: number): Table {
  if (isMoving(table) || table[0].potted) {
    return table;
  }
  const speed = MAX_SPEED * Math.max(0, Math.min(1, power));
  return table.map((b, i) =>
    i === 0
      ? { ...b, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }
      : b
  );
}

function roll(b: Ball) {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed === 0) {
    return;
  }
  const next = speed - FRICTION * STEP_S;
  if (next < STOP_SPEED) {
    b.vx = 0;
    b.vy = 0;
    return;
  }
  b.vx *= next / speed;
  b.vy *= next / speed;
  b.x += b.vx * STEP_S;
  b.y += b.vy * STEP_S;
}

const inPocket = (b: Ball) =>
  POCKETS.some(([x, y]) => Math.hypot(b.x - x, b.y - y) < POCKET_R);

function bounce(b: Ball) {
  if (b.x < BALL_R || b.x > TABLE_W - BALL_R) {
    b.vx = Math.abs(b.vx) * CUSHION * (b.x < 0.5 ? 1 : -1);
    b.x = Math.max(BALL_R, Math.min(TABLE_W - BALL_R, b.x));
  }
  if (b.y < BALL_R || b.y > TABLE_H - BALL_R) {
    b.vy = Math.abs(b.vy) * CUSHION * (b.y < TABLE_H / 2 ? 1 : -1);
    b.y = Math.max(BALL_R, Math.min(TABLE_H - BALL_R, b.y));
  }
}

/** Elastic hit of two equal balls; returns the closing speed. */
function collide(a: Ball, b: Ball): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= 2 * BALL_R || distance === 0) {
    return 0;
  }
  const nx = dx / distance;
  const ny = dy / distance;
  const push = (2 * BALL_R - distance) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) {
    return 0;
  }
  const j = ((1 + BALL_BOUNCE) / 2) * closing;
  a.vx -= j * nx;
  a.vy -= j * ny;
  b.vx += j * nx;
  b.vy += j * ny;
  return closing;
}

function tick(balls: Ball[], events: PoolEvents) {
  for (const [i, b] of balls.entries()) {
    if (b.potted) {
      continue;
    }
    roll(b);
    if (inPocket(b)) {
      Object.assign(b, { potted: true, vx: 0, vy: 0 });
      events.potted.push(i);
    } else {
      bounce(b);
    }
  }
  for (let i = 0; i < balls.length; i += 1) {
    for (let k = i + 1; k < balls.length; k += 1) {
      if (!(balls[i].potted || balls[k].potted)) {
        events.hit = Math.max(events.hit, collide(balls[i], balls[k]));
      }
    }
  }
}

/** Advances the table; stops early once every ball rests. */
export function advance(
  table: Table,
  steps: number
): { events: PoolEvents; table: Table } {
  const balls = table.map((b) => ({ ...b }));
  const events: PoolEvents = { hit: 0, potted: [] };
  for (let i = 0; i < steps && isMoving(balls); i += 1) {
    tick(balls, events);
  }
  return { events, table: balls };
}

/** Puts a potted cue ball back on the nearest free place behind the line. */
export function respotCue(table: Table): Table {
  if (!table[0].potted) {
    return table;
  }
  const free = (x: number, y: number) =>
    table.every(
      (b, i) => i === 0 || b.potted || Math.hypot(b.x - x, b.y - y) > 2 * BALL_R
    );
  for (let k = 0; k < 60; k += 1) {
    const x = HEAD[0] + (k % 2 === 0 ? 1 : -1) * Math.ceil((k % 10) / 2) * 0.07;
    const y = HEAD[1] + Math.floor(k / 10) * 0.06;
    if (free(x, y)) {
      return [ball(x, y), ...table.slice(1)];
    }
  }
  return [ball(...HEAD), ...table.slice(1)];
}

/* -------------------------------------------------------------- aiming */

export interface Preview {
  /** Direction the hit ball leaves in, null when a cushion comes first. */
  target: { dx: number; dy: number; x: number; y: number } | null;
  /** Centre of the cue ball at the first contact. */
  x: number;
  y: number;
}

export function preview(table: Table, angle: number): Preview {
  const [cue] = table;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let reach = Math.min(
    dx > 0 ? (TABLE_W - BALL_R - cue.x) / dx : Number.POSITIVE_INFINITY,
    dx < 0 ? (BALL_R - cue.x) / dx : Number.POSITIVE_INFINITY,
    dy > 0 ? (TABLE_H - BALL_R - cue.y) / dy : Number.POSITIVE_INFINITY,
    dy < 0 ? (BALL_R - cue.y) / dy : Number.POSITIVE_INFINITY
  );
  let hit: Ball | null = null;
  for (const b of table.slice(1)) {
    if (b.potted) {
      continue;
    }
    const along = (b.x - cue.x) * dx + (b.y - cue.y) * dy;
    const off = Math.abs((b.x - cue.x) * dy - (b.y - cue.y) * dx);
    if (along <= 0 || off >= 2 * BALL_R) {
      continue;
    }
    const at = along - Math.sqrt(4 * BALL_R * BALL_R - off * off);
    if (at < reach) {
      reach = Math.max(0, at);
      hit = b;
    }
  }
  const x = cue.x + dx * reach;
  const y = cue.y + dy * reach;
  return {
    target: hit && {
      dx: (hit.x - x) / (2 * BALL_R),
      dy: (hit.y - y) / (2 * BALL_R),
      x: hit.x,
      y: hit.y,
    },
    x,
    y,
  };
}

/* --------------------------------------------------------------- match */

export interface PoolMatch {
  /** Balls potted per player (solo: seat 0). */
  points: readonly [number, number];
  shots: number;
  turn: 0 | 1;
}

export const newMatch = (): PoolMatch => ({
  points: [0, 0],
  shots: 0,
  turn: 0,
});

/** Books a finished shot: a potted ball scores and keeps the turn, a potted
 * cue ball costs the turn (solo: one extra shot). */
export function endShot(
  m: PoolMatch,
  potted: readonly number[],
  solo: boolean
): PoolMatch {
  const scratch = potted.includes(0);
  const gained = potted.filter((i) => i !== 0).length;
  const points: [number, number] = [m.points[0], m.points[1]];
  points[m.turn] += gained;
  const keeps = solo || (gained > 0 && !scratch);
  let { turn } = m;
  if (!keeps) {
    turn = m.turn === 0 ? 1 : 0;
  }
  return { points, shots: m.shots + (solo && scratch ? 2 : 1), turn };
}

/** Points for clearing the table alone: 9 shots or fewer give 1000. */
export const soloScore = (shots: number) =>
  Math.max(50, 1000 - 40 * Math.max(0, shots - TARGET_COUNT));

/* ------------------------------------------------------------ computer */

export interface Shot {
  angle: number;
  power: number;
}

const BOT_ERROR: Record<BotLevel, number> = {
  easy: 0.07,
  hard: 0.008,
  medium: 0.028,
};

/** True when a ball rolls from a to b without touching another one. */
function clear(
  table: Table,
  a: readonly [number, number],
  b: readonly [number, number],
  skip: readonly number[]
): boolean {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const dx = (b[0] - a[0]) / length;
  const dy = (b[1] - a[1]) / length;
  return table.every((o, i) => {
    if (o.potted || skip.includes(i)) {
      return true;
    }
    const along = (o.x - a[0]) * dx + (o.y - a[1]) * dy;
    const off = Math.abs((o.x - a[0]) * dy - (o.y - a[1]) * dx);
    return along < 0 || along > length || off > 2 * BALL_R;
  });
}

/** The easiest pot on the table (straight, short, nothing in the way). */
export function bestShot(table: Table): Shot | null {
  const [cue] = table;
  let best: (Shot & { ease: number }) | null = null;
  for (const [i, b] of table.entries()) {
    if (i === 0 || b.potted) {
      continue;
    }
    for (const [px, py] of POCKETS) {
      const toPocket = Math.hypot(px - b.x, py - b.y);
      const ux = (px - b.x) / toPocket;
      const uy = (py - b.y) / toPocket;
      const gx = b.x - ux * 2 * BALL_R;
      const gy = b.y - uy * 2 * BALL_R;
      const toGhost = Math.hypot(gx - cue.x, gy - cue.y) || 0.001;
      const cut = ((gx - cue.x) * ux + (gy - cue.y) * uy) / toGhost;
      if (
        cut < 0.25 ||
        gx < BALL_R ||
        gx > TABLE_W - BALL_R ||
        gy < BALL_R ||
        gy > TABLE_H - BALL_R ||
        !clear(table, [b.x, b.y], [px, py], [0, i]) ||
        !clear(table, [cue.x, cue.y], [gx, gy], [0, i])
      ) {
        continue;
      }
      const ease = cut / (0.3 + toPocket * (0.4 + toGhost));
      if (!best || ease > best.ease) {
        // Fast enough to reach the pocket, with a reserve.
        const need = Math.sqrt(2 * FRICTION * (toPocket + 0.25)) / cut;
        const speed = Math.sqrt(need * need + 2 * FRICTION * toGhost);
        best = {
          angle: Math.atan2(gy - cue.y, gx - cue.x),
          ease,
          power: Math.min(1, (speed * 1.15) / MAX_SPEED),
        };
      }
    }
  }
  return best && { angle: best.angle, power: best.power };
}

export function botShot(
  table: Table,
  level: BotLevel,
  random: () => number
): Shot {
  const plan = bestShot(table);
  const error = (random() + random() + random() - 1.5) * BOT_ERROR[level];
  if (plan) {
    return { angle: plan.angle + error, power: plan.power };
  }
  // Nothing to pot: play the closest ball hard and hope.
  const [cue, ...targets] = table;
  const [near] = targets
    .filter((b) => !b.potted)
    .sort(
      (a, b) =>
        Math.hypot(a.x - cue.x, a.y - cue.y) -
        Math.hypot(b.x - cue.x, b.y - cue.y)
    );
  return {
    angle: near
      ? Math.atan2(near.y - cue.y, near.x - cue.x) + error
      : -Math.PI / 2,
    power: 0.9,
  };
}
