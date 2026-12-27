// Darts: board geometry, 301 scoring, the player's shaky hand and the computer
// — no React imports.
//
// Units: the outer edge of the double ring is at radius 1, x to the right, y
// down, 0/0 in the bull's eye.
import type { BotLevel } from "@/utils/boardSearch";

export const START_SCORE = 301;
export const DARTS_PER_TURN = 3;

/** Numbers clockwise from the top. */
export const NUMBERS = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
] as const;

/** Ring edges of a real board (mm / 170), keep scripts/build-dartboard.py in sync. */
export const RING = {
  bull: 6.35 / 170,
  doubleIn: 162 / 170,
  outerBull: 15.9 / 170,
  tripleIn: 99 / 170,
  tripleOut: 107 / 170,
} as const;

export interface Point {
  x: number;
  y: number;
}

export interface Hit {
  /** What was hit, e.g. "T20", "D5", "7", "25", "50" or "0". */
  label: string;
  value: number;
}

export function hitAt({ x, y }: Point): Hit {
  const r = Math.hypot(x, y);
  if (r > 1) {
    return { label: "0", value: 0 };
  }
  if (r <= RING.bull) {
    return { label: "50", value: 50 };
  }
  if (r <= RING.outerBull) {
    return { label: "25", value: 25 };
  }
  // Clockwise angle from the top; every number is 18° wide.
  const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1 + 1 / 40) % 1;
  const number = NUMBERS[Math.floor(turn * 20)];
  if (r >= RING.doubleIn) {
    return { label: `D${number}`, value: 2 * number };
  }
  return r >= RING.tripleIn && r <= RING.tripleOut
    ? { label: `T${number}`, value: 3 * number }
    : { label: String(number), value: number };
}

/** Middle of a field: ring 1 = single, 2 = double, 3 = triple. */
export function fieldCentre(number: number, ring: 1 | 2 | 3): Point {
  const angle = (NUMBERS.indexOf(number as 1) * Math.PI) / 10;
  const radius = {
    1: (RING.tripleOut + RING.doubleIn) / 2,
    2: (RING.doubleIn + 1) / 2,
    3: (RING.tripleIn + RING.tripleOut) / 2,
  }[ring];
  return { x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius };
}

/* ---------------------------------------------------------------- 301 */

export interface DartsState {
  /** Darts thrown in the current turn. */
  darts: Hit[];
  /** Points left per player. */
  left: readonly [number, number];
  thrown: readonly [number, number];
  turn: 0 | 1;
  /** Points left when the turn began (a bust goes back to it). */
  turnStart: number;
  winner: 0 | 1 | null;
}

export type ThrowResult = "bust" | "hit" | "win";

export const newDarts = (): DartsState => ({
  darts: [],
  left: [START_SCORE, START_SCORE],
  thrown: [0, 0],
  turn: 0,
  turnStart: START_SCORE,
  winner: null,
});

export const turnOver = (s: DartsState) =>
  s.winner !== null || s.darts.length >= DARTS_PER_TURN || isBust(s);

export const isBust = (s: DartsState) =>
  s.darts.length > 0 &&
  s.turnStart - s.darts.reduce((n, d) => n + d.value, 0) < 0;

const withSeat = (
  pair: readonly [number, number],
  seat: 0 | 1,
  value: number
): [number, number] => (seat === 0 ? [value, pair[1]] : [pair[0], value]);

/** One dart of the player on turn. Below zero is a bust: the turn is lost. */
export function throwDart(s: DartsState, hit: Hit): DartsState {
  if (turnOver(s)) {
    return s;
  }
  const rest = s.left[s.turn] - hit.value;
  return {
    ...s,
    darts: [...s.darts, hit],
    left: withSeat(s.left, s.turn, rest < 0 ? s.turnStart : rest),
    thrown: withSeat(s.thrown, s.turn, s.thrown[s.turn] + 1),
    winner: rest === 0 ? s.turn : null,
  };
}

export function nextTurn(s: DartsState): DartsState {
  const turn = s.turn === 0 ? 1 : 0;
  return { ...s, darts: [], turn, turnStart: s.left[turn] };
}

/* --------------------------------------------------------------- hands */

/** How far the aim drifts from the finger after `seconds` of holding. */
export function sway(seconds: number, phase: number): Point {
  // Calm at first, shakier the longer the dart is held.
  const size = 0.035 + 0.05 * Math.min(1, Math.max(0, seconds - 0.6) / 2.5);
  return {
    x:
      size * Math.sin(2.3 * seconds + phase) +
      0.4 * size * Math.sin(5.1 * seconds + 2 * phase),
    y:
      size * Math.cos(1.9 * seconds + 1.7 * phase) +
      0.4 * size * Math.sin(4.3 * seconds + phase),
  };
}

/** Normally distributed number (Box–Muller). */
export function gauss(random: () => number): number {
  return (
    Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
  );
}

const BOT_SPREAD: Record<BotLevel, number> = {
  easy: 0.3,
  hard: 0.075,
  medium: 0.16,
};

/** Where a sensible player aims with `left` points to go. */
export function targetFor(left: number): Point {
  if (left > 60) {
    return fieldCentre(20, 3);
  }
  if (left === 50) {
    return { x: 0, y: 0 };
  }
  if (left <= 20) {
    return fieldCentre(left, 1);
  }
  if (left <= 40) {
    // Finish on a double, or leave an even number with a small single.
    return left % 2 === 0 ? fieldCentre(left / 2, 2) : fieldCentre(1, 1);
  }
  return fieldCentre(Math.min(20, left - 32 > 0 ? left - 32 : 20), 1);
}

export function botThrow(
  left: number,
  level: BotLevel,
  random: () => number
): Point {
  const aim = targetFor(left);
  const spread = BOT_SPREAD[level];
  return {
    x: aim.x + spread * gauss(random),
    y: aim.y + spread * gauss(random),
  };
}
