import "./helpers/gameMocks";

import { createElement } from "react";

import { getGameById } from "@/data/games";
import {
  deal,
  LAYOUTS,
  packBoard,
  removePair,
  unpackBoard,
} from "@/games/mahjong/logic";
import { DailyProvider } from "@/hooks/useDaily";
import { useDailyStore } from "@/store/useDailyStore";
import { DAILY_GAMES, seededRandom } from "@/utils/daily";

import { type Harness, mountGame, touchEvent } from "./helpers/gameHarness";

const SDK_LEVELS = ["sdkEasy", "sdkMedium", "sdkHard"];
const empty = { attempt: null, results: {} };

/** The game as the host shows it on a day when it is the daily one. */
function open(id: string): Harness {
  const day = DAILY_GAMES.indexOf(id as never) + 1;
  const Game = getGameById(id)?.loadComponent();
  if (!Game) {
    throw new Error(id);
  }
  const h = mountGame(() =>
    createElement(DailyProvider, { value: day }, createElement(Game))
  );
  h.layoutAll();
  return h;
}

const attempt = () =>
  JSON.parse(useDailyStore.getState().attempt?.state ?? "null");

/** Starts the game and plays a little: enough to change what is saved. */
const PLAY: Record<string, (h: Harness) => Promise<void>> = {
  "cabin-lights": async (h) => {
    h.press("gameTapToStart");
    await h.monkey(1500, { avoid: ["gamePause"] });
  },
  mahjong: async (h) => {
    h.press((l) => l.startsWith("mj"));
    await h.advance(7000);
    h.press((l) => l.includes("mjShuffle"));
    h.press((l) => l.includes("mjHint"));
  },
  "map-pin": async (h) => {
    h.press("mapWorld");
    h.layoutAll();
    await h.advance(100);
  },
  "mini-golf": async (h) => {
    h.press("play");
    h.layoutAll();
    const field = h.r.root.findByProps({ testID: "golf-field" });
    h.act(() => field.props.onResponderGrant(touchEvent(100, 100)));
    h.act(() => field.props.onResponderMove(touchEvent(100, 130)));
    const now = h.r.root.findByProps({ testID: "golf-field" });
    h.act(() => now.props.onResponderRelease(touchEvent(100, 130)));
    // Leaves while the ball is rolling.
    await h.advance(50);
  },
  "number-guess": async (h) => {
    h.press((l) => l.startsWith("ngDigits"));
    for (const key of ["1", "2", "3", "4", "5", "ENTER"]) {
      h.press(key);
    }
    await h.advance(100);
  },
  "sliding-puzzle": async (h) => {
    h.press("gameTapToStart");
    await h.advance(12_000);
    await h.monkey(2000, { avoid: ["gamePause"] });
  },
  sudoku: async (h) => {
    // Start, then the only difficulty.
    h.pressNode(h.candidates()[0]);
    h.press((l) => SDK_LEVELS.includes(l));
    await h.advance(7000);
    h.press((l) => l.includes("sdkHint"));
  },
};

describe("unfinished daily games", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useDailyStore.setState(empty);
  });
  afterEach(() => jest.useRealTimers());

  it.each(DAILY_GAMES)("%s goes on where it was left", async (id) => {
    const first = open(id);
    await PLAY[id](first);
    const saved = attempt();
    expect(saved).not.toBeNull();
    first.unmount();

    const again = open(id);
    expect(again.has("gameTapToStart")).toBe(false);
    again.press("gameResume");
    expect(attempt()).toEqual(saved);
    // No result is recorded by leaving.
    expect([...first.calls, ...again.calls]).toHaveLength(0);
    again.unmount();
  });

  it("a shot, a guess and a hint stay used", async () => {
    const golf = open("mini-golf");
    await PLAY["mini-golf"](golf);
    expect(attempt().strokes).toBe(1);
    golf.unmount();
    const number = open("number-guess");
    await PLAY["number-guess"](number);
    expect(attempt()).toEqual(["12345"]);
    number.unmount();
    const sudoku = open("sudoku");
    await PLAY.sudoku(sudoku);
    expect(attempt().hintsUsed).toBe(1);
    sudoku.unmount();
  });

  it("the store keeps one attempt and drops it with the result", () => {
    const { recordDaily, saveAttempt } = useDailyStore.getState();
    saveAttempt(4, "1");
    saveAttempt(5, "2");
    expect(useDailyStore.getState().attempt).toEqual({ day: 5, state: "2" });
    recordDaily(5, 100);
    saveAttempt(5, "3");
    expect(useDailyStore.getState().attempt).toBeNull();
  });

  it("an attempt of another day is ignored", () => {
    useDailyStore.setState({ attempt: { day: 9, state: '["11111"]' } });
    const h = open("number-guess");
    expect(h.has((l) => l.startsWith("ngDigits"))).toBe(true);
    h.unmount();
  });

  it("mahjong boards survive packing", () => {
    for (const id of ["easy", "jet", "turtle"] as const) {
      const { board, solution } = deal(LAYOUTS[id], seededRandom(3));
      const later = removePair(board, ...solution[0]);
      expect(unpackBoard(packBoard(board, id), id)).toEqual(board);
      expect(unpackBoard(packBoard(later, id), id)).toEqual(later);
    }
  });
});
