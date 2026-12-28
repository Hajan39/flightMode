import "./helpers/gameMocks";

import CheckersGame from "@/games/checkers";
import {
  checkersBot,
  checkersMoves,
  newCheckers,
  playCheckers,
} from "@/games/checkers/logic";
import ChessGame from "@/games/chess";
import { chessBot, chessMoves, newChess, playChess } from "@/games/chess/logic";
import { useSavedMatchStore } from "@/store/useSavedMatchStore";
import { seededRandom } from "@/utils/daily";
import { replayMoves, type SavedMove } from "@/utils/savedMatch";

import { mountGame } from "./helpers/gameHarness";

const chess = { moves: chessMoves, newGame: newChess, play: playChess };
const checkers = {
  moves: checkersMoves,
  newGame: newCheckers,
  play: playCheckers,
};

/** Random games, stored and read back as JSON like on the phone. */
function replays<S, M extends object>(rules: {
  moves: (s: S) => M[];
  newGame: () => S;
  play: (s: S, m: M) => S;
}) {
  return Array.from({ length: 20 }, (_, seed) => {
    const random = seededRandom(seed);
    let state = rules.newGame();
    const states = [state];
    const played: M[] = [];
    for (let i = 0; i < 120; i += 1) {
      const moves = rules.moves(state);
      if (moves.length === 0) {
        break;
      }
      const move = moves[Math.floor(random() * moves.length)];
      state = rules.play(state, move);
      states.push(state);
      played.push(move);
    }
    const stored = JSON.parse(JSON.stringify(played)) as SavedMove[];
    return {
      original: { history: states, trail: played },
      replayed: replayMoves(rules, stored),
    };
  });
}

describe("saved board games", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useSavedMatchStore.setState({ matches: {} });
  });
  afterEach(() => jest.useRealTimers());

  it("chess and draughts come back exactly as they were", () => {
    for (const { original, replayed } of [
      ...replays(chess),
      ...replays(checkers),
    ]) {
      expect(replayed).toEqual(original);
    }
  });

  it("stops at a move that is not legal", () => {
    const broken = [
      { from: 52, to: 36 },
      { from: 0, to: 63 },
    ];
    expect(replayMoves(chess, broken).trail).toHaveLength(1);
  });

  it("chess: leave, come back, go on; the end forgets the game", async () => {
    const first = mountGame(ChessGame);
    first.press("vsTwoPlayers");
    for (const sq of ["f2", "f3", "e7", "e5"]) {
      first.press((l) => l.startsWith(sq));
    }
    first.unmount();
    expect(useSavedMatchStore.getState().matches.chess.moves).toHaveLength(2);

    const second = mountGame(ChessGame);
    // Looking into a new game does not lose the old one.
    second.press("vsTwoPlayers");
    second.unmount();

    const third = mountGame(ChessGame);
    expect(third.press((l) => l.startsWith("gameResume"))).toBe(true);
    for (const sq of ["g2", "g4", "d8", "h4"]) {
      third.press((l) => l.startsWith(sq));
    }
    await third.advance(1000);
    expect(third.calls).toHaveLength(1);
    expect(useSavedMatchStore.getState().matches.chess).toBeUndefined();
    third.unmount();
  });

  it("the computer moves when a game is left on its turn", async () => {
    const state = newChess();
    const move = chessBot(state, "easy", seededRandom(1));
    useSavedMatchStore.getState().saveMatch("chess", {
      moves: [move as unknown as SavedMove],
      opponent: "easy",
    });
    const h = mountGame(ChessGame);
    h.press((l) => l.startsWith("gameResume"));
    await h.advance(1500);
    expect(useSavedMatchStore.getState().matches.chess.moves).toHaveLength(2);
    h.unmount();
  });

  it("draughts: taking back the only move leaves nothing to resume", () => {
    const move = checkersBot(newCheckers(), "easy");
    const name = (sq = 0) => `${"abcdefgh"[sq % 8]}${8 - Math.floor(sq / 8)}`;
    const h = mountGame(CheckersGame);
    h.press("vsTwoPlayers");
    h.press((l) => l.startsWith(name(move?.from)));
    h.press((l) => l.startsWith(name(move?.to)));
    expect(useSavedMatchStore.getState().matches.checkers).toBeDefined();
    expect(h.press((l) => l.includes("solUndo"))).toBe(true);
    expect(useSavedMatchStore.getState().matches.checkers).toBeUndefined();
    h.unmount();
  });
});
