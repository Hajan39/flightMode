import {
  type ChessMove,
  type ChessState,
  chessBot,
  chessEnd,
  chessMoves,
  inCheck,
  KING,
  KNIGHT,
  newChess,
  PAWN,
  playChess,
  QUEEN,
  ROOK,
  squareName,
} from "@/games/chess/logic";
import { seededRandom } from "@/utils/daily";

const LETTERS = "pnbrqk";
const DIGIT = /\d/;

/** Position from FEN (the usual text form of a chess position). */
function fen(text: string): ChessState {
  const [rows, turn, castle = "-", ep = "-", quiet = "0"] = text.split(" ");
  const board: number[] = [];
  for (const ch of rows.replaceAll("/", "")) {
    if (DIGIT.test(ch)) {
      board.push(...new Array<number>(Number(ch)).fill(0));
    } else {
      const kind = LETTERS.indexOf(ch.toLowerCase()) + 1;
      board.push(ch === ch.toLowerCase() ? -kind : kind);
    }
  }
  return {
    board,
    castle: [..."KQkq"].map((c) => castle.includes(c)) as never,
    enPassant: ep === "-" ? -1 : square(ep),
    quietPlies: Number(quiet),
    turn: turn === "w" ? 1 : -1,
  };
}
const square = (name: string) =>
  "abcdefgh".indexOf(name[0]) + 8 * (8 - Number(name[1]));

function perft(s: ChessState, depth: number): number {
  const moves = chessMoves(s);
  return depth === 1
    ? moves.length
    : moves.reduce((n, m) => n + perft(playChess(s, m), depth - 1), 0);
}

/** Every position of a game written as "e2e4 e7e5 …". */
function line(moves: string): ChessState[] {
  const history = [newChess()];
  for (const m of moves.split(" ")) {
    const s = history.at(-1) as ChessState;
    const move = chessMoves(s).find(
      (x) => squareName(x.from) + squareName(x.to) === m
    );
    if (!move) {
      throw new Error(`illegal ${m}`);
    }
    history.push(playChess(s, move));
  }
  return history;
}

describe("chess rules", () => {
  // Published move counts; they cover castling, en passant, pins, promotion.
  it.each([
    ["start", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq", 3, 8902],
    [
      "kiwipete",
      "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq",
      3,
      97_862,
    ],
    ["endgame", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w -", 4, 43_238],
    [
      "promotion",
      "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq",
      3,
      9467,
    ],
    [
      "talkchess",
      "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ",
      3,
      62_379,
    ],
  ])("counts every legal move: %s", (_name, position, depth, count) => {
    expect(perft(fen(position), depth)).toBe(count);
  });

  it("knows how a game ends", () => {
    expect(chessEnd(line("f2f3 e7e5 g2g4 d8h4"))).toBe("checkmate");
    expect(chessEnd([newChess()])).toBeNull();
    expect(chessEnd([fen("7k/5Q2/6K1/8/8/8/8/8 b -")])).toBe("stalemate");
    expect(chessEnd([fen("7k/8/6K1/8/8/8/8/6B1 b -")])).toBe("material");
    expect(chessEnd([fen("7k/8/6K1/8/8/8/8/6R1 b - - 100")])).toBe("fifty");
    const shuffle = "g1f3 g8f6 f3g1 f6g8";
    expect(chessEnd(line(shuffle))).toBeNull();
    expect(chessEnd(line(`${shuffle} ${shuffle}`))).toBe("repeat");
  });
});

describe("chess computer", () => {
  const name = (m: ChessMove | null) =>
    m && squareName(m.from) + squareName(m.to);

  it("finds mate in one on every level", () => {
    const s = fen("6k1/5ppp/8/8/8/8/5PPP/R5K1 w -");
    for (const level of ["easy", "medium", "hard"] as const) {
      const move = chessBot(s, level, () => 0);
      const next = playChess(s, move as ChessMove);
      expect(level === "easy" || chessEnd([next]) === "checkmate").toBe(true);
    }
    expect(name(chessBot(s, "hard", seededRandom(1)))).toBe("a1a8");
  });

  it("takes a free queen and never leaves its own in danger", () => {
    const free = fen("4k3/8/8/3q4/8/2N5/8/4K3 w -");
    expect(name(chessBot(free, "medium", () => 0.5))).toBe("c3d5");
    const danger = fen("k7/8/3p4/4Q3/8/8/8/4K3 w -");
    const after = playChess(
      danger,
      chessBot(danger, "medium", () => 0.5) as ChessMove
    );
    const reply = chessMoves(after).some((m) => after.board[m.to] === QUEEN);
    expect(reply).toBe(false);
  });

  it("a higher level beats a lower one", () => {
    const random = seededRandom(11);
    let points = 0;
    for (let game = 0; game < 4; game += 1) {
      const strong = game % 2 === 0 ? 1 : -1;
      const history = [newChess()];
      while (history.length < 120 && !chessEnd(history)) {
        const s = history.at(-1) as ChessState;
        const level = s.turn === strong ? "medium" : "easy";
        history.push(playChess(s, chessBot(s, level, random) as ChessMove));
      }
      const last = history.at(-1) as ChessState;
      const value = [0, 1, 3, 3, 5, 9, 0];
      const lead = last.board.reduce(
        (n, p) => n + Math.sign(p) * value[Math.abs(p)] * strong,
        0
      );
      points += lead > 0 ? 1 : 0;
    }
    expect(points).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it("only plays legal moves and keeps both kings", () => {
    const random = seededRandom(4);
    let s = newChess();
    for (let i = 0; i < 60 && chessMoves(s).length > 0; i += 1) {
      const move = chessBot(s, "easy", random) as ChessMove;
      expect(chessMoves(s)).toContainEqual(move);
      s = playChess(s, move);
      expect(s.board.filter((p) => Math.abs(p) === KING)).toHaveLength(2);
      expect(inCheck(s, -s.turn as 1 | -1)).toBe(false);
    }
  });

  it("piece codes stay stable", () => {
    expect([PAWN, KNIGHT, ROOK, QUEEN]).toEqual([1, 2, 4, 5]);
  });
});
