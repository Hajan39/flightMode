import { HOLES } from "@/games/mini-golf/holes";
import {
  advance,
  BALL_R,
  FIELD_H,
  FIELD_W,
  type GolfState,
  generateHole,
  type Hole,
  newState,
  SLOPE_R,
  scoreFor,
  shoot,
  starsFor,
} from "@/games/mini-golf/logic";
import { dailyRandom } from "@/utils/daily";

import generatedSolutions from "./helpers/golfSolutions.json";

type Shot = readonly [angle: number, power: number];

/** A way to play every hole within par (each shot from hole clock 0 on). */
const SOLUTIONS: readonly (readonly Shot[])[] = [
  [[0.995, 1]],
  [[0.812, 1]],
  [[4.241, 1]],
  [[3.927, 0.9]],
  [[1.021, 1]],
  [[1.309, 0.9]],
  [
    [5.969, 1],
    [0.698, 0.8],
  ],
  [[0.969, 0.9]],
  [[2.278, 1]],
  [[2.042, 1]],
  [
    [4.948, 1],
    [0.175, 1],
  ],
  [[0.785, 0.8]],
  [[4.791, 1]],
  [[3.822, 0.9]],
  [[4.503, 1]],
  [
    [4.294, 0.9],
    [0.262, 0.5],
  ],
  [
    [3.744, 1],
    [0, 0.5],
  ],
  [
    [0.628, 1],
    [0, 0.65],
  ],
  ...(generatedSolutions as unknown as Shot[][]),
];

const inside = (s: GolfState) =>
  s.x > BALL_R - 1e-9 &&
  s.x < FIELD_W - BALL_R + 1e-9 &&
  s.y > BALL_R - 1e-9 &&
  s.y < FIELD_H - BALL_R + 1e-9;

/** Plays a shot until the ball rests; throws if it leaves the field. */
function play(hole: Hole, state: GolfState, [angle, power]: Shot): GolfState {
  let s = shoot(state, angle, power);
  for (let i = 0; i < 400 && s.moving; i += 1) {
    s = advance(hole, s, 24).state;
    if (!inside(s)) {
      throw new Error(`ball left the field at ${s.x}, ${s.y}`);
    }
  }
  if (s.moving) {
    throw new Error("ball never stops");
  }
  return s;
}

describe("mini-golf holes", () => {
  it("there are 90 of them, all different", () => {
    expect(HOLES).toHaveLength(90);
    expect(SOLUTIONS).toHaveLength(90);
    expect(new Set(HOLES.map((h) => JSON.stringify(h))).size).toBe(90);
  });

  it.each(HOLES.map((h, i) => [i + 1, h] as const))(
    "hole %i can be played within par",
    (id, hole) => {
      const shots = SOLUTIONS[id - 1];
      const end = shots.reduce(
        (s, shot) => play(hole, s, shot),
        newState(hole)
      );
      expect(end.sunk).toBe(true);
      expect(end.strokes).toBe(shots.length);
      expect(shots.length).toBeLessThanOrEqual(hole.par);
    }
  );

  it("generated holes: any shot comes to rest inside the field", () => {
    for (let day = 1; day <= 60; day += 1) {
      const hole = generateHole(dailyRandom("mini-golf", day));
      let s = newState(hole);
      for (let k = 0; k < 4 && !s.sunk; k += 1) {
        s = play(hole, s, [day + k * 1.7, 1]);
      }
      expect(s.strokes).toBeGreaterThan(0);
    }
  });
});

describe("mini-golf rules", () => {
  const water: Hole = {
    hole: [0.5, 0.2],
    par: 2,
    start: [0.5, 1.3],
    water: [[0, 0.8, 1, 0.2]],
  };

  it("water costs a stroke and sends the ball back", () => {
    const s = play(water, newState(water), [-Math.PI / 2, 0.8]);
    expect([s.x, s.y, s.strokes, s.sunk]).toEqual([0.5, 1.3, 2, false]);
  });

  it("a ball that is too fast rolls over the hole", () => {
    const hole: Hole = { hole: [0.5, 1.1], par: 2, start: [0.5, 1.3] };
    const first = advance(hole, shoot(newState(hole), -Math.PI / 2, 1), 60);
    expect(first.state.sunk).toBe(false);
    expect(first.state.y).toBeLessThan(1.05);
    expect(play(hole, newState(hole), [-Math.PI / 2, 0.35]).sunk).toBe(true);
  });

  it("a ball that would stop next to the hole slides in", () => {
    const hole: Hole = { hole: [0.5, 0.5], par: 2, start: [0.5, 0.9] };
    for (let side = -0.1; side <= 0.1; side += 0.02) {
      const beside = { ...newState(hole), x: 0.5 + side, y: 0.53 };
      const end = play(hole, beside, [-Math.PI / 2, 0.1]);
      expect(end.sunk).toBe(true);
    }
    // Outside the dip nothing pulls.
    const far = { ...newState(hole), x: 0.5 + SLOPE_R + 0.01, y: 0.5 };
    expect(play(hole, far, [0, 0.1]).sunk).toBe(false);
  });

  it("no wall crosses the dip around a hole", () => {
    for (const { hole, walls = [] } of HOLES) {
      for (const [x1, y1, x2, y2] of walls) {
        for (let k = 0; k <= 1; k += 0.02) {
          const x = x1 + (x2 - x1) * k;
          const y = y1 + (y2 - y1) * k;
          expect(Math.hypot(x - hole[0], y - hole[1])).toBeGreaterThan(SLOPE_R);
        }
      }
    }
  });

  it("no new shot while the ball rolls", () => {
    const rolling = shoot(newState(water), 0, 0.5);
    expect(shoot(rolling, 1, 1)).toBe(rolling);
  });

  it("scores by par", () => {
    expect([1, 2, 3, 4, 9].map((n) => scoreFor(n, 3))).toEqual([
      300, 150, 100, 50, 10,
    ]);
    expect([1, 3, 4, 5].map((n) => starsFor(n, 3))).toEqual([3, 3, 2, 1]);
  });
});
