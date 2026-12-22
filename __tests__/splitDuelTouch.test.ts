/**
 * Split Duel multi-touch input: the pure hit-test / touch tracker, and the
 * real screen driven by raw touch events (two fingers at once), including the
 * reaction-time origin and leaving the app mid-round.
 */
import "./helpers/gameMocks";

import { AppState, View } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import {
  type ActiveTouches,
  type Challenge,
  hitTest,
  TAP_SLOP,
  type TouchTarget,
  trackTouches,
} from "@/games/split-duel/logic";
import { type Harness, labelOf, mountGame, must } from "./helpers/gameHarness";

let mockChallenges: Challenge[] = [];
jest.mock("@/games/split-duel/logic", () => ({
  ...jest.requireActual("@/games/split-duel/logic"),
  pickChallenges: () => mockChallenges,
}));

const target = (
  id: string,
  seat: 0 | 1,
  y: number,
  action: TouchTarget["action"] = "tap"
): TouchTarget => ({
  action,
  id,
  rect: { height: 50, width: 100, x: 10, y },
  seat,
});
const at = (identifier: number, pageX: number, pageY: number) => ({
  identifier,
  pageX,
  pageY,
});
/** The top pane (seat 1) is rendered first. */
const TOP_WON = /sdRoundWon.*sdRoundLost/;
const DOTS = /●+/g;
const NONE: ActiveTouches = new Map();

describe("hitTest", () => {
  const targets = [target("a", 0, 0), target("b", 1, 100)];

  it("finds the target under the point; edges are half-open", () => {
    expect(hitTest(targets, 10, 0)?.id).toBe("a");
    expect(hitTest(targets, 109, 149)?.id).toBe("b");
    expect(hitTest(targets, 110, 120)).toBeNull();
    expect(hitTest(targets, 50, 75)).toBeNull();
    expect(hitTest([], 50, 25)).toBeNull();
  });
});

describe("trackTouches", () => {
  const holds = [target("h0", 0, 300, "hold"), target("h1", 1, 0, "hold")];
  const taps = [target("t0", 0, 300), target("t1", 1, 0)];
  const summary = (r: ReturnType<typeof trackTouches>) =>
    r.actions.map((a) => `${a.type}:${a.target.seat}`);

  it("attributes two simultaneous holds and their releases by finger", () => {
    const one = trackTouches(NONE, "start", [at(0, 50, 310)], holds);
    const two = trackTouches(one.active, "start", [at(1, 50, 10)], holds);
    expect([summary(one), summary(two)]).toEqual([
      ["holdStart:0"],
      ["holdStart:1"],
    ]);
    // Finger 0 is lifted over the other player's button: still seat 0.
    const three = trackTouches(two.active, "end", [at(0, 50, 10)], holds);
    expect(summary(three)).toEqual(["holdEnd:0"]);
    const four = trackTouches(three.active, "end", [at(1, 50, 10)], holds);
    expect(summary(four)).toEqual(["holdEnd:1"]);
    expect(four.active.size).toBe(0);
  });

  it("handles both fingers in one event, and a repeated event only once", () => {
    const both = [at(0, 50, 310), at(1, 50, 10)];
    const down = trackTouches(NONE, "start", both, holds);
    expect(summary(down)).toEqual(["holdStart:0", "holdStart:1"]);
    expect(summary(trackTouches(down.active, "start", both, holds))).toEqual(
      []
    );
    const up = trackTouches(down.active, "end", both, holds);
    expect(summary(up)).toEqual(["holdEnd:0", "holdEnd:1"]);
    expect(summary(trackTouches(up.active, "end", both, holds))).toEqual([]);
  });

  it("ignores a second finger on a held button", () => {
    const one = trackTouches(NONE, "start", [at(0, 50, 310)], holds);
    const two = trackTouches(one.active, "start", [at(1, 60, 320)], holds);
    expect(summary(two)).toEqual([]);
    expect(
      summary(trackTouches(two.active, "end", [at(1, 60, 320)], holds))
    ).toEqual([]);
  });

  it("taps on release, unless the finger slid off or was cancelled", () => {
    const { active } = trackTouches(NONE, "start", [at(0, 50, 340)], taps);
    const release = (y: number, phase: "end" | "cancel" = "end") =>
      summary(trackTouches(active, phase, [at(0, 50, y)], taps));
    expect(release(340)).toEqual(["tap:0"]);
    expect(release(350 + TAP_SLOP - 1)).toEqual(["tap:0"]);
    expect(release(350 + TAP_SLOP)).toEqual([]);
    expect(release(340, "cancel")).toEqual([]);
  });

  it("reports a cancelled hold as cancelled, not released", () => {
    const { active } = trackTouches(NONE, "start", [at(0, 50, 310)], holds);
    expect(
      summary(trackTouches(active, "cancel", [at(0, 50, 310)], holds))
    ).toEqual(["holdCancel:0"]);
  });
});

describe("split-duel screen", () => {
  const hold: Challenge = { kind: "hold", targetMs: 2000 };
  const math: Challenge = {
    answer: 2,
    kind: "math",
    options: [2, 3],
    prompt: "1 + 1",
  };
  const green: Challenge = { delayMs: 1000, kind: "green" };
  const color: Challenge = {
    kind: "color",
    steps: [
      { atMs: 0, color: "blue" },
      { atMs: 1000, color: "red" },
    ],
    target: "red",
    totalMs: 5000,
  };
  let rects: Map<unknown, { x: number; y: number }>;
  let h: Harness;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-03-10T09:00:00Z") });
    // Every measured view gets its own 100×50 slot, 100 px apart.
    rects = new Map();
    const { measureInWindow } = View.prototype as unknown as {
      measureInWindow: jest.Mock;
    };
    measureInWindow.mockImplementation(function measure(
      this: unknown,
      done: (x: number, y: number, w: number, h: number) => void
    ) {
      const rect = rects.get(this) ?? { x: 0, y: rects.size * 100 };
      rects.set(this, rect);
      done(rect.x, rect.y, 100, 50);
    });
  });
  afterEach(() => {
    h.unmount();
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const start = async (first: Challenge) => {
    mockChallenges = [first, green, math, green, math];
    const Game = jest.requireActual("@/games/split-duel").default;
    h = mountGame(Game);
    must(h.press("start"), "start button");
    await h.advance(2500, 100);
  };
  const area = () =>
    h.r.root.find(
      (n) =>
        typeof n.type === "string" && typeof n.props.onTouchStart === "function"
    );
  /** The control of a seat; the top pane (seat 1) is rendered first. */
  const control = (label: string, seat: 0 | 1): ReactTestInstance =>
    must(h.findAll(label)[seat === 1 ? 0 : 1], `${label} of seat ${seat}`);
  const centre = (n: ReactTestInstance) => {
    for (let p: ReactTestInstance | null = n; p; p = p.parent) {
      const rect = p.instance ? rects.get(p.instance) : undefined;
      if (rect) {
        return { pageX: rect.x + 50, pageY: rect.y + 25 };
      }
    }
    const [inner] = n.findAll((c) => rects.has(c.instance));
    const rect = must(rects.get(inner?.instance), "measured control");
    return { pageX: rect.x + 50, pageY: rect.y + 25 };
  };
  const touch = (
    type: "onTouchStart" | "onTouchEnd" | "onTouchCancel",
    identifier: number,
    point: { pageX: number; pageY: number }
  ) =>
    h.act(() =>
      area().props[type]({
        nativeEvent: { changedTouches: [{ identifier, ...point }] },
      })
    );

  const holdLabels = () =>
    h.r.root
      .findAll(
        (n) =>
          typeof n.type === "string" &&
          (labelOf(n) === "sdHold" || labelOf(n) === "sdHolding") &&
          n.props.accessibilityRole === "button"
      )
      .map(labelOf);

  test("both players hold at once; the closer release wins", async () => {
    await start(hold);
    const top = centre(control("sdHold", 1));
    const bottom = centre(control("sdHold", 0));
    touch("onTouchStart", 0, bottom);
    expect(holdLabels()).toEqual(["sdHold", "sdHolding"]);
    touch("onTouchStart", 1, top);
    expect(holdLabels()).toEqual(["sdHolding", "sdHolding"]);
    await h.advance(1000, 100);
    touch("onTouchEnd", 0, bottom);
    expect(holdLabels()).toEqual(["sdHolding", "sdHold"]);
    await h.advance(1000, 100);
    touch("onTouchEnd", 1, top);
    // Seat 1 (rendered first) hit 2.0 s exactly, seat 0 let go at 1.0 s.
    expect(h.screen()).toMatch(TOP_WON);
  });

  test("a cancelled hold can be started again", async () => {
    await start(hold);
    const bottom = centre(control("sdHold", 0));
    touch("onTouchStart", 0, bottom);
    touch("onTouchCancel", 0, bottom);
    expect(holdLabels()).toEqual(["sdHold", "sdHold"]);
    touch("onTouchStart", 1, bottom);
    expect(holdLabels()).toEqual(["sdHold", "sdHolding"]);
  });

  test("a finger resting on one pane does not block the other player", async () => {
    await start(math);
    touch("onTouchStart", 0, centre(control("3", 0)));
    const answer = centre(control("2", 1));
    touch("onTouchStart", 1, answer);
    touch("onTouchEnd", 1, answer);
    expect(h.screen()).toMatch(TOP_WON);
  });

  test("green: the reaction counts from the moment it turned green", async () => {
    await start(green);
    await h.advance(1000, 100);
    await h.advance(300, 100);
    const pad = centre(control("sdTapNow", 0));
    touch("onTouchStart", 0, pad);
    touch("onTouchEnd", 0, pad);
    expect(h.screen()).toContain("sdReaction(ms=300)");
  });

  test("colour: the reaction counts from the target colour's appearance", async () => {
    await start(color);
    await h.advance(1000, 50);
    await h.advance(250, 50);
    const pad = centre(control("sdTapWhen(color=sdColorRed)", 0));
    touch("onTouchStart", 0, pad);
    touch("onTouchEnd", 0, pad);
    expect(h.screen()).toContain("sdReaction(ms=250)");
  });

  test("screen reader: TalkBack's activate action picks an answer", async () => {
    await start(math);
    h.pressNode(control("2", 1));
    expect(h.screen()).toMatch(TOP_WON);
  });

  test("screen reader: VoiceOver taps start and end a hold", async () => {
    await start(hold);
    const activate = (label: string) =>
      h.act(() =>
        h.r.root
          .findAll(
            (n) =>
              n.props.accessibilityLabel === label &&
              typeof n.props.onAccessibilityTap === "function"
          )[0]
          .props.onAccessibilityTap()
      );
    activate("sdHold");
    expect(holdLabels()).toEqual(["sdHolding", "sdHold"]);
    await h.advance(2000, 100);
    activate("sdHolding");
    expect(holdLabels()).toEqual(["sdHold", "sdHold"]);
  });

  test("leaving the app restarts the mini-round with the same score", async () => {
    // gameMocks stubs useAutoPause; run the real hook on a fake AppState.
    const listeners = new Set<(s: string) => void>();
    const setAppState = (s: string) =>
      h.act(() => {
        for (const l of [...listeners]) {
          l(s);
        }
      });
    jest.spyOn(AppState, "addEventListener").mockImplementation(((
      _: string,
      l: (s: string) => void
    ) => {
      listeners.add(l);
      return { remove: () => listeners.delete(l) };
    }) as unknown as typeof AppState.addEventListener);
    const mocked = jest.requireMock("@/hooks/useAutoPause");
    const { useAutoPause } = jest.requireActual("@/hooks/useAutoPause");
    const stub = mocked.useAutoPause;
    mocked.useAutoPause = useAutoPause;
    AppState.currentState = "active";

    try {
      await start(math);
      const answer = centre(control("2", 0));
      touch("onTouchStart", 0, answer);
      touch("onTouchEnd", 0, answer);
      const score = h.screen().match(DOTS);

      // Away while the result shows: the next round must not start unseen.
      setAppState("background");
      await h.advance(60_000, 1000);
      expect(h.screen()).toContain("sdGetReady");
      setAppState("active");
      await h.advance(2500, 100);
      expect(h.screen()).toContain("sdTapGreen");

      // Away during the live round: nothing is decided, same round again.
      setAppState("inactive");
      setAppState("background");
      await h.advance(60_000, 1000);
      expect(h.screen()).toContain("sdGetReady");
      expect(h.screen()).toContain("mpRoundOf(round=2,total=5)");
      expect(h.calls).toHaveLength(0);
      setAppState("active");
      await h.advance(2500, 100);
      expect(h.screen()).toContain("sdTapGreen");
      expect(h.screen()).toContain("mpRoundOf(round=2,total=5)");
      expect(h.screen().match(DOTS)).toEqual(score);
    } finally {
      mocked.useAutoPause = stub;
    }
  });
});
