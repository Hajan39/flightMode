// Complete chess rules and the computer opponent — no React imports.
//
// Squares: 0 = a8 … 7 = h8 … 63 = h1. White is positive and moves up.
import {
  type BotLevel,
  bestMove,
  type SearchGame,
  type SearchLimits,
} from "@/utils/boardSearch";

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export type Side = 1 | -1;

export interface ChessState {
  /** Piece per square; sign = colour, 0 = empty. */
  board: readonly number[];
  /** White king side, white queen side, black king side, black queen side. */
  castle: readonly [boolean, boolean, boolean, boolean];
  /** Square a pawn just jumped over, or -1. */
  enPassant: number;
  /** Half moves since the last capture or pawn move. */
  quietPlies: number;
  turn: Side;
}

export interface ChessMove {
  from: number;
  /** Piece a pawn turns into on the last rank. */
  promotion?: number;
  to: number;
}

export type ChessEnd =
  | "checkmate"
  | "fifty"
  | "material"
  | "repeat"
  | "stalemate";

const BACK = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];

export function newChess(): ChessState {
  return {
    board: [
      ...BACK.map((p) => -p),
      ...new Array<number>(8).fill(-PAWN),
      ...new Array<number>(32).fill(0),
      ...new Array<number>(8).fill(PAWN),
      ...BACK,
    ],
    castle: [true, true, true, true],
    enPassant: -1,
    quietPlies: 0,
    turn: 1,
  };
}

const rowOf = (sq: number) => Math.floor(sq / 8);
const colOf = (sq: number) => sq % 8;
export const squareName = (sq: number) =>
  `${"abcdefgh"[colOf(sq)]}${8 - rowOf(sq)}`;

type Step = readonly [number, number];
const STRAIGHT: readonly Step[] = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
const DIAGONAL: readonly Step[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const ALL = [...STRAIGHT, ...DIAGONAL];
const JUMPS: readonly Step[] = [
  [1, 2],
  [2, 1],
  [-1, 2],
  [-2, 1],
  [1, -2],
  [2, -1],
  [-1, -2],
  [-2, -1],
];

/** Squares reachable from every square, computed once. */
const jumpTable = (steps: readonly Step[]) =>
  Array.from({ length: 64 }, (_, sq) =>
    steps
      .map(([dr, dc]) => [rowOf(sq) + dr, colOf(sq) + dc])
      .filter(([r, c]) => r >= 0 && r < 8 && c >= 0 && c < 8)
      .map(([r, c]) => r * 8 + c)
  );
const rayTable = (steps: readonly Step[]) =>
  Array.from({ length: 64 }, (_, sq) =>
    steps.map(([dr, dc]) => {
      const ray: number[] = [];
      let r = rowOf(sq) + dr;
      let c = colOf(sq) + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8) {
        ray.push(r * 8 + c);
        r += dr;
        c += dc;
      }
      return ray;
    })
  );
const KNIGHT_TO = jumpTable(JUMPS);
const KING_TO = jumpTable(ALL);
const STRAIGHT_RAYS = rayTable(STRAIGHT);
const DIAGONAL_RAYS = rayTable(DIAGONAL);

const seenOnRay = (
  board: readonly number[],
  rays: readonly (readonly number[])[],
  piece: number,
  queen: number
) =>
  rays.some((ray) => {
    const first = ray.find((sq) => board[sq] !== 0);
    return (
      first !== undefined && (board[first] === piece || board[first] === queen)
    );
  });

/** True when `by` attacks the square. */
export function isAttacked(
  board: readonly number[],
  sq: number,
  by: Side
): boolean {
  const row = rowOf(sq) + by; // a white pawn attacks from one row below
  if (row >= 0 && row < 8) {
    const c = colOf(sq);
    if (
      (c > 0 && board[row * 8 + c - 1] === by * PAWN) ||
      (c < 7 && board[row * 8 + c + 1] === by * PAWN)
    ) {
      return true;
    }
  }
  return (
    KNIGHT_TO[sq].some((s) => board[s] === by * KNIGHT) ||
    KING_TO[sq].some((s) => board[s] === by * KING) ||
    seenOnRay(board, STRAIGHT_RAYS[sq], by * ROOK, by * QUEEN) ||
    seenOnRay(board, DIAGONAL_RAYS[sq], by * BISHOP, by * QUEEN)
  );
}

export const kingSquare = (board: readonly number[], side: Side) =>
  board.indexOf(side * KING);

export const inCheck = (s: ChessState, side: Side = s.turn) =>
  isAttacked(s.board, kingSquare(s.board, side), -side as Side);

const PROMOTIONS = [QUEEN, ROOK, BISHOP, KNIGHT];

function addPawnMove(out: ChessMove[], from: number, to: number) {
  if (rowOf(to) === 0 || rowOf(to) === 7) {
    for (const promotion of PROMOTIONS) {
      out.push({ from, promotion, to });
    }
  } else {
    out.push({ from, to });
  }
}

function pawnMoves(
  s: ChessState,
  from: number,
  out: ChessMove[],
  capturesOnly: boolean
) {
  const dir = -8 * s.turn;
  const to = from + dir;
  const promotes = rowOf(to) === 0 || rowOf(to) === 7;
  if (s.board[to] === 0 && (promotes || !capturesOnly)) {
    addPawnMove(out, from, to);
    if (rowOf(from) === (s.turn === 1 ? 6 : 1) && s.board[to + dir] === 0) {
      out.push({ from, to: to + dir });
    }
  }
  for (const side of [-1, 1]) {
    const c = colOf(from) + side;
    const target = to + side;
    if (
      c >= 0 &&
      c < 8 &&
      (s.board[target] * s.turn < 0 || target === s.enPassant)
    ) {
      addPawnMove(out, from, target);
    }
  }
}

function castlingMoves(s: ChessState, out: ChessMove[]) {
  const home = s.turn === 1 ? 60 : 4;
  const offset = s.turn === 1 ? 0 : 2;
  const enemy = -s.turn as Side;
  const free = (squares: number[]) => squares.every((q) => s.board[q] === 0);
  const safe = (squares: number[]) =>
    squares.every((q) => !isAttacked(s.board, q, enemy));
  if (
    s.castle[offset] &&
    free([home + 1, home + 2]) &&
    safe([home, home + 1, home + 2])
  ) {
    out.push({ from: home, to: home + 2 });
  }
  if (
    s.castle[offset + 1] &&
    free([home - 1, home - 2, home - 3]) &&
    safe([home, home - 1, home - 2])
  ) {
    out.push({ from: home, to: home - 2 });
  }
}

const raysOf = (kind: number, from: number) => {
  if (kind === ROOK) {
    return STRAIGHT_RAYS[from];
  }
  return kind === BISHOP
    ? DIAGONAL_RAYS[from]
    : [...STRAIGHT_RAYS[from], ...DIAGONAL_RAYS[from]];
};

function slide(
  s: ChessState,
  from: number,
  kind: number,
  add: (from: number, to: number) => void
) {
  for (const ray of raysOf(kind, from)) {
    for (const to of ray) {
      add(from, to);
      if (s.board[to] !== 0) {
        break;
      }
    }
  }
}

function pseudoMoves(s: ChessState, capturesOnly: boolean): ChessMove[] {
  const out: ChessMove[] = [];
  const add = (from: number, to: number) => {
    const target = s.board[to] * s.turn;
    if (target < 0 || (target === 0 && !capturesOnly)) {
      out.push({ from, to });
    }
  };
  for (let from = 0; from < 64; from += 1) {
    const kind = s.board[from] * s.turn;
    if (kind <= 0) {
      continue;
    }
    if (kind === PAWN) {
      pawnMoves(s, from, out, capturesOnly);
    } else if (kind === KNIGHT || kind === KING) {
      for (const to of (kind === KNIGHT ? KNIGHT_TO : KING_TO)[from]) {
        add(from, to);
      }
    } else {
      slide(s, from, kind, add);
    }
  }
  if (!capturesOnly) {
    castlingMoves(s, out);
  }
  return out;
}

/** Corner squares of the castling rights, in the order of `castle`. */
const ROOK_HOME = [63, 56, 7, 0];

export function playChess(s: ChessState, move: ChessMove): ChessState {
  const board = s.board.slice();
  const piece = board[move.from];
  const pawn = Math.abs(piece) === PAWN;
  const capture = board[move.to] !== 0;
  board[move.from] = 0;
  board[move.to] = move.promotion ? move.promotion * s.turn : piece;
  if (pawn && move.to === s.enPassant) {
    board[move.to + 8 * s.turn] = 0;
  }
  const king = Math.abs(piece) === KING;
  if (king && Math.abs(move.to - move.from) === 2) {
    const right = move.to > move.from;
    board[right ? move.to + 1 : move.to - 2] = 0;
    board[right ? move.to - 1 : move.to + 1] = ROOK * s.turn;
  }
  const keeps = (i: number) =>
    s.castle[i] &&
    !(king && i < 2 === (s.turn === 1)) &&
    move.from !== ROOK_HOME[i] &&
    move.to !== ROOK_HOME[i];
  return {
    board,
    castle: [keeps(0), keeps(1), keeps(2), keeps(3)],
    enPassant:
      pawn && Math.abs(move.to - move.from) === 16
        ? (move.from + move.to) / 2
        : -1,
    quietPlies: pawn || capture ? 0 : s.quietPlies + 1,
    turn: -s.turn as Side,
  };
}

const VALUE = [0, 100, 320, 330, 500, 900, 0];

/** Captures of big pieces by small ones first. */
const promise = (s: ChessState, m: ChessMove) => {
  const victim = Math.abs(s.board[m.to]);
  return (
    (victim ? 10 * VALUE[victim] - VALUE[Math.abs(s.board[m.from])] : 0) +
    (m.promotion ? VALUE[m.promotion] : 0)
  );
};

function legal(s: ChessState, capturesOnly: boolean): ChessMove[] {
  return pseudoMoves(s, capturesOnly).filter(
    (m) => !inCheck(playChess(s, m), s.turn)
  );
}

export const chessMoves = (s: ChessState) => legal(s, false);

const samePosition = (a: ChessState, b: ChessState) =>
  a.turn === b.turn &&
  a.enPassant === b.enPassant &&
  a.castle.every((v, i) => v === b.castle[i]) &&
  a.board.every((v, i) => v === b.board[i]);

/** Neither side can ever mate: bare kings, or one minor piece on the board. */
function deadPosition(board: readonly number[]): boolean {
  const rest = board.map(Math.abs).filter((p) => p !== 0 && p !== KING);
  return (
    rest.length === 0 ||
    (rest.length === 1 && (rest[0] === KNIGHT || rest[0] === BISHOP))
  );
}

/** How the game ended, or null. `history` holds every position, latest last. */
export function chessEnd(history: readonly ChessState[]): ChessEnd | null {
  const s = history.at(-1) as ChessState;
  if (chessMoves(s).length === 0) {
    return inCheck(s) ? "checkmate" : "stalemate";
  }
  if (deadPosition(s.board)) {
    return "material";
  }
  if (s.quietPlies >= 100) {
    return "fifty";
  }
  return history.filter((h) => samePosition(h, s)).length >= 3
    ? "repeat"
    : null;
}

/* ------------------------------------------------------------- computer */

/** Bonus for good squares, white's view, row 8 first (piece-square tables). */
// biome-ignore format: one table row per board row
const PAWN_TABLE = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];
/** Distance to the centre, 0 (centre) … 6 (corner). */
const EDGE = Array.from({ length: 64 }, (_, sq) =>
  Math.floor(Math.abs(rowOf(sq) - 3.5) + Math.abs(colOf(sq) - 3.5) - 1)
);
const CENTRE_WEIGHT = [0, 0, 10, 5, 1, 2, 0];

function squareBonus(kind: number, sq: number, endgame: boolean): number {
  if (kind === PAWN) {
    return PAWN_TABLE[sq];
  }
  if (kind === KING) {
    if (endgame) {
      return -8 * EDGE[sq];
    }
    // Behind its pawns on either wing, never in the middle of the board.
    const c = colOf(sq);
    return rowOf(sq) === 7
      ? [20, 30, 10, 0, 0, 10, 30, 20][c]
      : -20 * (7 - rowOf(sq));
  }
  return -CENTRE_WEIGHT[kind] * EDGE[sq];
}

function evaluate(s: ChessState): number {
  let heavy = 0;
  for (const p of s.board) {
    const kind = Math.abs(p);
    if (kind !== PAWN) {
      heavy += VALUE[kind];
    }
  }
  const endgame = heavy < 2600;
  let sum = 0;
  for (let sq = 0; sq < 64; sq += 1) {
    const p = s.board[sq];
    if (p > 0) {
      sum += VALUE[p] + squareBonus(p, sq, endgame);
    } else if (p < 0) {
      // Black sees the board mirrored.
      sum -=
        VALUE[-p] + squareBonus(-p, (7 - rowOf(sq)) * 8 + colOf(sq), endgame);
    }
  }
  return sum * s.turn;
}

const MATE = 100_000;
const ordered = (s: ChessState, moves: ChessMove[]) =>
  moves.sort((a, b) => promise(s, b) - promise(s, a));

const SEARCH: SearchGame<ChessState, ChessMove> = {
  evaluate,
  forcing: (s) => ordered(s, legal(s, true)),
  moves: (s) => ordered(s, legal(s, false)),
  noMoves: (s, ply) => (inCheck(s) ? ply - MATE : 0),
  play: playChess,
  side: (s) => (s.turn === 1 ? 0 : 1),
};

const LIMITS: Record<BotLevel, SearchLimits> = {
  easy: { depth: 1, nodes: 2000, noise: 160 },
  hard: { depth: 4, nodes: 7000, noise: 6 },
  medium: { depth: 2, nodes: 5000, noise: 40 },
};

export const chessBot = (
  s: ChessState,
  level: BotLevel,
  random?: () => number
) => bestMove(SEARCH, s, LIMITS[level], random);
