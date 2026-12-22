/**
 * Pure game logic for Split Duel — a shared-screen, simultaneous 2-player
 * reflex duel. Kept free of React so it can be unit-tested.
 */

export type ColorId = "red" | "blue" | "green" | "yellow" | "purple" | "orange";

export const COLOR_IDS: ColorId[] = [
  "red",
  "blue",
  "green",
  "yellow",
  "purple",
  "orange",
];

export const COLOR_HEX: Record<ColorId, string> = {
  blue: "#42a5f5",
  green: "#66bb6a",
  orange: "#ffa726",
  purple: "#ab47bc",
  red: "#ef5350",
  yellow: "#ffd54f",
};

export type Challenge =
  | {
      kind: "color";
      target: ColorId;
      /** Disc color timeline; `atMs` is the offset from round start. */
      steps: { color: ColorId; atMs: number }[];
      /** Total timeline length before the round times out. */
      totalMs: number;
    }
  | { kind: "odd"; grid: string[]; oddIndex: number }
  | { kind: "hold"; targetMs: number }
  | { kind: "math"; prompt: string; options: number[]; answer: number }
  | { kind: "green"; delayMs: number };

export type ChallengeKind = Challenge["kind"];

export const CHALLENGE_KINDS: ChallengeKind[] = [
  "color",
  "odd",
  "hold",
  "math",
  "green",
];

export const ROUNDS_TO_WIN = 3;
export const MAX_ROUNDS = 5;

type Rng = () => number;

function pick<T>(arr: readonly T[], rng: Rng): T {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const ODD_SETS: [string, string][] = [
  ["✈️", "🛩️"],
  ["🧳", "🎒"],
  ["🌙", "⭐"],
  ["🍎", "🍅"],
  ["🐶", "🐱"],
  ["☁️", "🌥️"],
  ["🟦", "🟪"],
  ["🔵", "🟣"],
  ["😀", "😃"],
  ["🟢", "🟩"],
  ["🚀", "🛸"],
  ["🍩", "🥯"],
];

export function makeColorChallenge(rng: Rng): Challenge {
  const target = pick(COLOR_IDS, rng);
  const steps: { color: ColorId; atMs: number }[] = [];
  let at = 0;
  // 5–8 steps of 550–900 ms; guarantee the target appears at least once,
  // never first (so an instant tap is always a false start).
  const count = 5 + Math.floor(rng() * 4);
  const targetPos = 1 + Math.floor(rng() * (count - 1));
  let prev: ColorId | null = null;
  for (let i = 0; i < count; i += 1) {
    let color: ColorId;
    if (i === targetPos) {
      color = target;
    } else {
      do {
        color = pick(COLOR_IDS, rng);
      } while (color === target || color === prev);
    }
    steps.push({ atMs: at, color });
    at += 550 + Math.floor(rng() * 350);
    prev = color;
  }
  return { kind: "color", steps, target, totalMs: at + 600 };
}

/** Disc color visible at `elapsedMs` (last step whose `atMs` ≤ elapsed). */
export function colorAt(
  challenge: Extract<Challenge, { kind: "color" }>,
  elapsedMs: number
): ColorId {
  let current = challenge.steps[0].color;
  for (const step of challenge.steps) {
    if (step.atMs <= elapsedMs) {
      current = step.color;
    } else {
      break;
    }
  }
  return current;
}

export function makeOddChallenge(rng: Rng): Challenge {
  const [common, odd] = shuffle(pick(ODD_SETS, rng), rng) as [string, string];
  const oddIndex = Math.floor(rng() * 9);
  const grid = Array.from({ length: 9 }, (_, i) =>
    i === oddIndex ? odd : common
  );
  return { grid, kind: "odd", oddIndex };
}

export function makeHoldChallenge(rng: Rng): Challenge {
  // 2.0 s – 3.5 s in 0.5 s steps so the target reads nicely.
  const targetMs = 2000 + Math.floor(rng() * 4) * 500;
  return { kind: "hold", targetMs };
}

export function makeMathChallenge(rng: Rng): Challenge {
  const a = 2 + Math.floor(rng() * 18);
  const b = 2 + Math.floor(rng() * 18);
  const plus = rng() < 0.6;
  const answer = plus ? a + b : Math.abs(a - b);
  const prompt = plus ? `${a} + ${b}` : `${Math.max(a, b)} − ${Math.min(a, b)}`;
  let wrong = answer + (rng() < 0.5 ? -1 : 1) * (1 + Math.floor(rng() * 3));
  if (wrong < 0 || wrong === answer) {
    wrong = answer + 2;
  }
  const options = rng() < 0.5 ? [answer, wrong] : [wrong, answer];
  return { answer, kind: "math", options, prompt };
}

export function makeGreenChallenge(rng: Rng): Challenge {
  return { delayMs: 1000 + Math.floor(rng() * 3000), kind: "green" };
}

export function makeChallenge(
  kind: ChallengeKind,
  rng: Rng = Math.random
): Challenge {
  switch (kind) {
    case "color":
      return makeColorChallenge(rng);
    case "odd":
      return makeOddChallenge(rng);
    case "hold":
      return makeHoldChallenge(rng);
    case "math":
      return makeMathChallenge(rng);
    case "green":
      return makeGreenChallenge(rng);
    default:
      // Exhaustive over ChallengeKind — unreachable.
      return kind satisfies never;
  }
}

/** `n` challenges with at least 3 distinct kinds and no immediate repeats. */
export function pickChallenges(n: number, rng: Rng = Math.random): Challenge[] {
  const kinds: ChallengeKind[] = [];
  let pool = shuffle(CHALLENGE_KINDS, rng);
  while (kinds.length < n) {
    if (pool.length === 0) {
      pool = shuffle(CHALLENGE_KINDS, rng);
    }
    const next = pool.shift() as ChallengeKind;
    if (kinds.at(-1) === next) {
      pool.push(next);
      continue;
    }
    kinds.push(next);
  }
  return kinds.map((k) => makeChallenge(k, rng));
}

/** Seat (0/1) closest to the target hold time, or null on an exact tie. */
export function resolveHold(
  targetMs: number,
  heldMs: [number | null, number | null]
): 0 | 1 | null {
  const [a, b] = heldMs;
  if (a === null && b === null) {
    return null;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return 0;
  }
  const da = Math.abs(a - targetMs);
  const db = Math.abs(b - targetMs);
  if (da === db) {
    return null;
  }
  return da < db ? 0 : 1;
}

/** Match is over when someone reaches ROUNDS_TO_WIN or MAX_ROUNDS were played. */
export function isMatchOver(
  wins: [number, number],
  roundsPlayed: number
): boolean {
  return (
    wins[0] >= ROUNDS_TO_WIN ||
    wins[1] >= ROUNDS_TO_WIN ||
    roundsPlayed >= MAX_ROUNDS
  );
}

/* ------------------------------------------------------- multi-touch */

export interface Rect {
  height: number;
  width: number;
  x: number;
  y: number;
}

/** One on-screen control of one player. */
export interface TouchTarget {
  action: "tap" | "hold";
  id: string;
  /** Grid index / math option for tap targets that carry a value. */
  payload?: number;
  /** On-screen bounding box in window coordinates. */
  rect: Rect;
  seat: 0 | 1;
}

/** The part of a native touch the game needs (`nativeEvent.changedTouches`). */
export interface TouchPoint {
  identifier: number | string;
  pageX: number;
  pageY: number;
}

export type TouchPhase = "start" | "end" | "cancel";

export interface TouchAction {
  target: TouchTarget;
  type: "tap" | "holdStart" | "holdEnd" | "holdCancel";
}

/** Fingers currently down, each with the target it went down on. */
export type ActiveTouches = ReadonlyMap<number | string, TouchTarget>;

/** How far a finger may drift off a target and still count as a tap. */
export const TAP_SLOP = 20;

const contains = (rect: Rect, x: number, y: number, slop = 0) =>
  x >= rect.x - slop &&
  x < rect.x + rect.width + slop &&
  y >= rect.y - slop &&
  y < rect.y + rect.height + slop;

/** The target under a point, or null. */
export function hitTest(
  targets: Iterable<TouchTarget>,
  x: number,
  y: number
): TouchTarget | null {
  for (const target of targets) {
    if (contains(target.rect, x, y)) {
      return target;
    }
  }
  return null;
}

function releaseAction(
  target: TouchTarget,
  touch: TouchPoint,
  phase: "end" | "cancel"
): TouchAction | null {
  if (target.action === "hold") {
    return { target, type: phase === "end" ? "holdEnd" : "holdCancel" };
  }
  // Like a button press: it counts on release, unless the finger slid away.
  return phase === "end" &&
    contains(target.rect, touch.pageX, touch.pageY, TAP_SLOP)
    ? { target, type: "tap" }
    : null;
}

/**
 * Folds one raw touch event into the set of active touches. A release always
 * belongs to the target its finger went down on, wherever it is lifted.
 * Safe to call twice with the same event (native may repeat an event once per
 * changed touch or per touched view).
 */
export function trackTouches(
  active: ActiveTouches,
  phase: TouchPhase,
  changed: Iterable<TouchPoint>,
  targets: Iterable<TouchTarget>
): { actions: TouchAction[]; active: ActiveTouches } {
  const next = new Map(active);
  const actions: TouchAction[] = [];
  const available = [...targets];
  for (const touch of changed) {
    const owned = next.get(touch.identifier);
    if (phase !== "start") {
      if (owned) {
        next.delete(touch.identifier);
        const action = releaseAction(owned, touch, phase);
        if (action) {
          actions.push(action);
        }
      }
      continue;
    }
    const target = owned ? null : hitTest(available, touch.pageX, touch.pageY);
    if (!target) {
      continue;
    }
    if (target.action === "hold") {
      // A second finger on a held button must not restart or end the hold.
      if ([...next.values()].some((t) => t.id === target.id)) {
        continue;
      }
      actions.push({ target, type: "holdStart" });
    }
    next.set(touch.identifier, target);
  }
  return { actions, active: next };
}
