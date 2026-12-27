import {
  type CheckersMove,
  type CheckersState,
  checkersBot,
  checkersMoves,
  checkersWinner,
  MAN,
  newCheckers,
  playCheckers,
  QUEEN,
  QUIET_LIMIT,
} from "@/games/checkers/logic";
import { seededRandom } from "@/utils/daily";

const sq = (name: string) =>
  "abcdefgh".indexOf(name[0]) + 8 * (8 - Number(name[1]));

function position(
  pieces: Record<string, number>,
  turn: 1 | -1 = 1
): CheckersState {
  const board = new Array<number>(64).fill(0);
  for (const [name, piece] of Object.entries(pieces)) {
    board[sq(name)] = piece;
  }
  return { board, chain: -1, quietPlies: 0, turn };
}

const targets = (s: CheckersState) =>
  checkersMoves(s)
    .map((m) => m.to)
    .sort((a, b) => a - b);

describe("draughts rules", () => {
  it("starts with 12 men each and 7 moves", () => {
    const s = newCheckers();
    expect(s.board.filter((p) => p === MAN)).toHaveLength(12);
    expect(s.board.filter((p) => p === -MAN)).toHaveLength(12);
    expect(s.board[sq("a1")]).toBe(MAN);
    expect(checkersMoves(s)).toHaveLength(7);
  });

  it("a man must capture, only forwards, and goes on capturing", () => {
    const s = position({
      a1: MAN,
      b6: -MAN,
      c3: MAN,
      d2: -MAN,
      d4: -MAN,
      d6: -MAN,
    });
    expect(checkersMoves(s)).toEqual([
      { captured: sq("d4"), from: sq("c3"), to: sq("e5") },
    ]);
    const next = playCheckers(s, checkersMoves(s)[0]);
    expect([next.turn, next.chain]).toEqual([1, sq("e5")]);
    const done = playCheckers(next, checkersMoves(next)[0]);
    // On c7 there is nothing left to capture forwards.
    expect([done.turn, done.chain]).toEqual([-1, -1]);
    expect(done.board[sq("d6")]).toBe(0);
  });

  it("a man is crowned on the last row and the move ends", () => {
    const s = position({ c7: MAN, f6: -MAN, h2: -MAN });
    const next = playCheckers(s, checkersMoves(s)[0]);
    expect(next.board.includes(QUEEN)).toBe(true);
    expect(next.turn).toBe(-1);
  });

  it("a queen moves far, captures from a distance and goes first", () => {
    expect(checkersMoves(position({ a1: QUEEN, h2: -MAN }))).toHaveLength(7);
    const s = position({ a1: QUEEN, b6: -MAN, c5: MAN, d4: -MAN });
    expect(checkersMoves(s).every((m) => m.from === sq("a1"))).toBe(true);
    expect(targets(s)).toEqual(
      [sq("e5"), sq("f6"), sq("g7"), sq("h8")].sort((a, b) => a - b)
    );
    // Two pieces behind each other cannot be jumped.
    expect(targets(position({ a1: QUEEN, c3: -MAN, d4: -MAN }))).toEqual([
      sq("b2"),
    ]);
  });

  it("whoever cannot move loses; endless queen moves are a draw", () => {
    expect(checkersWinner(position({ a1: MAN }, -1))).toBe(1);
    expect(checkersWinner(position({ a5: MAN, b6: -MAN, c7: -MAN }))).toBe(-1);
    const s = position({ a1: QUEEN, h2: -QUEEN });
    expect(checkersWinner(s)).toBeNull();
    expect(checkersWinner({ ...s, quietPlies: QUIET_LIMIT })).toBe(0);
  });
});

describe("draughts computer", () => {
  it("plays legal games to the end and the hard level wins them", () => {
    const random = seededRandom(9);
    let wins = 0;
    for (let game = 0; game < 4; game += 1) {
      const strong = game % 2 === 0 ? 1 : -1;
      let s = newCheckers();
      for (let i = 0; i < 400 && checkersWinner(s) === null; i += 1) {
        const level = s.turn === strong ? "hard" : "easy";
        const move = checkersBot(s, level, random) as CheckersMove;
        expect(checkersMoves(s)).toContainEqual(move);
        s = playCheckers(s, move);
      }
      wins += checkersWinner(s) === strong ? 1 : 0;
    }
    expect(wins).toBeGreaterThanOrEqual(3);
  }, 60_000);
});
