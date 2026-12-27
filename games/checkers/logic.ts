// Draughts on an 8×8 board (Czech rules) and the computer — no React imports.
//
// - Men move and capture diagonally forwards; a man reaching the last row
//   becomes a queen and the move ends.
// - Queens move and capture any distance along a diagonal, both ways.
// - Capturing is compulsory and goes on while possible; when a queen can
//   capture, a queen has to.
//
// A multiple capture is played as single steps: `chain` is the piece that has
// to go on and the turn stays with the same side.
import {
  type BotLevel,
  bestMove,
  type SearchGame,
  type SearchLimits,
} from "@/utils/boardSearch";

export const MAN = 1;
export const QUEEN = 2;
export type Side = 1 | -1;

export interface CheckersState {
  /** Same squares as chess: 0 = a8 … 63 = h1; white (positive) moves up. */
  board: readonly number[];
  /** Square of the piece in the middle of a multiple capture, or -1. */
  chain: number;
  /** Single moves since the last capture or man move. */
  quietPlies: number;
  turn: Side;
}

export interface CheckersMove {
  /** Square of the captured piece. */
  captured?: number;
  from: number;
  to: number;
}

/** Drawn after this many queen-only moves without a capture. */
export const QUIET_LIMIT = 40;

const isDark = (sq: number) => (Math.floor(sq / 8) + (sq % 8)) % 2 === 1;

export function newCheckers(): CheckersState {
  return {
    board: Array.from({ length: 64 }, (_, sq) => {
      if (!isDark(sq)) {
        return 0;
      }
      if (sq < 24) {
        return -MAN;
      }
      return sq >= 40 ? MAN : 0;
    }),
    chain: -1,
    quietPlies: 0,
    turn: 1,
  };
}

/** The four diagonals from every square: up-left, up-right, down-left, down-right. */
const RAYS = Array.from({ length: 64 }, (_, sq) =>
  [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ].map(([dr, dc]) => {
    const ray: number[] = [];
    let r = Math.floor(sq / 8) + dr;
    let c = (sq % 8) + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      ray.push(r * 8 + c);
      r += dr;
      c += dc;
    }
    return ray;
  })
);

const forward = (sq: number, side: Side) =>
  side === 1 ? RAYS[sq].slice(0, 2) : RAYS[sq].slice(2);

function capturesFrom(s: CheckersState, from: number): CheckersMove[] {
  const queen = Math.abs(s.board[from]) === QUEEN;
  const out: CheckersMove[] = [];
  for (const ray of queen ? RAYS[from] : forward(from, s.turn)) {
    const at = queen ? ray.findIndex((sq) => s.board[sq] !== 0) : 0;
    const captured = ray[at];
    if (captured === undefined || s.board[captured] * s.turn >= 0) {
      continue;
    }
    for (const to of ray.slice(at + 1, queen ? undefined : at + 2)) {
      if (s.board[to] !== 0) {
        break;
      }
      out.push({ captured, from, to });
    }
  }
  return out;
}

function stepsFrom(s: CheckersState, from: number): CheckersMove[] {
  const queen = Math.abs(s.board[from]) === QUEEN;
  const out: CheckersMove[] = [];
  for (const ray of queen ? RAYS[from] : forward(from, s.turn)) {
    for (const to of queen ? ray : ray.slice(0, 1)) {
      if (s.board[to] !== 0) {
        break;
      }
      out.push({ from, to });
    }
  }
  return out;
}

function captures(s: CheckersState): CheckersMove[] {
  if (s.chain >= 0) {
    return capturesFrom(s, s.chain);
  }
  const own = s.board.flatMap((p, sq) => (p * s.turn > 0 ? [sq] : []));
  const all = own.flatMap((sq) => capturesFrom(s, sq));
  const byQueen = all.filter((m) => Math.abs(s.board[m.from]) === QUEEN);
  return byQueen.length > 0 ? byQueen : all;
}

export function checkersMoves(s: CheckersState): CheckersMove[] {
  const forced = captures(s);
  if (forced.length > 0 || s.chain >= 0) {
    return forced;
  }
  return s.board.flatMap((p, sq) => (p * s.turn > 0 ? stepsFrom(s, sq) : []));
}

export function playCheckers(s: CheckersState, m: CheckersMove): CheckersState {
  const board = s.board.slice();
  const piece = board[m.from];
  const crowned =
    Math.abs(piece) === MAN && Math.floor(m.to / 8) === (s.turn === 1 ? 0 : 7);
  board[m.from] = 0;
  board[m.to] = crowned ? QUEEN * s.turn : piece;
  if (m.captured !== undefined) {
    board[m.captured] = 0;
  }
  const moved = {
    board,
    chain: m.to,
    quietPlies:
      m.captured !== undefined || Math.abs(piece) === MAN
        ? 0
        : s.quietPlies + 1,
    turn: s.turn,
  };
  return m.captured !== undefined &&
    !crowned &&
    capturesFrom(moved, m.to).length > 0
    ? moved
    : { ...moved, chain: -1, turn: -s.turn as Side };
}

/** 1 / -1 = winner, 0 = draw, null = the game goes on. */
export function checkersWinner(s: CheckersState): Side | 0 | null {
  if (checkersMoves(s).length === 0) {
    return -s.turn as Side;
  }
  return s.quietPlies >= QUIET_LIMIT ? 0 : null;
}

/* ------------------------------------------------------------- computer */

function evaluate(s: CheckersState): number {
  let sum = 0;
  for (let sq = 0; sq < 64; sq += 1) {
    const p = s.board[sq];
    if (p === 0) {
      continue;
    }
    const side = p > 0 ? 1 : -1;
    const row = Math.floor(sq / 8);
    const col = sq % 8;
    if (Math.abs(p) === QUEEN) {
      sum += side * 420;
    } else {
      const advanced = side === 1 ? 7 - row : row;
      const guard = advanced === 0 ? 14 : 0; // keeps the enemy from crowning
      const middle = col >= 2 && col <= 5 ? 4 : 0;
      sum += side * (100 + advanced * 5 + guard + middle);
    }
  }
  return sum * s.turn;
}

const SEARCH: SearchGame<CheckersState, CheckersMove> = {
  evaluate,
  forcing: captures,
  moves: checkersMoves,
  noMoves: (_s, ply) => ply - 100_000,
  play: playCheckers,
  side: (s) => (s.turn === 1 ? 0 : 1),
};

const LIMITS: Record<BotLevel, SearchLimits> = {
  easy: { depth: 1, nodes: 1000, noise: 70 },
  hard: { depth: 9, nodes: 14_000, noise: 3 },
  medium: { depth: 3, nodes: 5000, noise: 18 },
};

export const checkersBot = (
  s: CheckersState,
  level: BotLevel,
  random?: () => number
) => bestMove(SEARCH, s, LIMITS[level], random);
