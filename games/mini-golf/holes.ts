import type { Hole } from "./logic";
import { MORE_HOLES } from "./moreHoles";

/**
 * The 18 hand-made holes, then the generated ones
 * (scripts/build-golf-holes.mjs). `__tests__/miniGolf.test.ts` replays a recorded solution of
 * each one within par, so after changing a hole its solution must be found
 * again.
 */
export const HOLES: readonly Hole[] = [
  // 1 — straight ahead
  { hole: [0.5, 0.25], par: 2, start: [0.5, 1.3] },
  // 2 — one gate
  {
    hole: [0.22, 0.25],
    par: 2,
    start: [0.3, 1.32],
    walls: [[0, 0.8, 0.62, 0.8]],
  },
  // 3 — dogleg
  {
    hole: [0.82, 0.2],
    par: 2,
    start: [0.18, 1.32],
    walls: [
      [0.36, 1.5, 0.36, 0.5],
      [0.36, 0.5, 1, 0.5],
    ],
  },
  // 4 — bunkers
  {
    hole: [0.5, 0.2],
    par: 2,
    sand: [
      [0.3, 0.75, 0.4, 0.22],
      [0.05, 0.32, 0.35, 0.16],
      [0.62, 0.32, 0.33, 0.16],
    ],
    start: [0.5, 1.32],
  },
  // 5 — pinball
  {
    bumpers: [
      [0.3, 0.9, 0.06],
      [0.7, 0.9, 0.06],
      [0.5, 0.68, 0.07],
      [0.25, 0.45, 0.05],
      [0.75, 0.45, 0.05],
    ],
    hole: [0.5, 0.2],
    par: 2,
    start: [0.5, 1.32],
  },
  // 6 — the bridge
  {
    hole: [0.75, 0.2],
    par: 2,
    start: [0.25, 1.32],
    water: [
      [0, 0.62, 0.4, 0.3],
      [0.6, 0.62, 0.4, 0.3],
    ],
  },
  // 7 — slalom
  {
    hole: [0.82, 0.16],
    par: 3,
    start: [0.18, 1.36],
    walls: [
      [0, 1.12, 0.66, 1.12],
      [0.34, 0.76, 1, 0.76],
      [0, 0.4, 0.66, 0.4],
    ],
  },
  // 8 — frozen lake
  {
    hole: [0.5, 0.16],
    ice: [[0, 0.4, 1, 0.7]],
    par: 2,
    start: [0.5, 1.34],
    walls: [
      [0.3, 0.72, 0.7, 0.72],
      [0.32, 0.3, 0.32, 0.12],
    ],
  },
  // 9 — propeller
  {
    hole: [0.5, 0.2],
    par: 2,
    spinners: [{ len: 0.36, speed: 1.6, x: 0.5, y: 0.75 }],
    start: [0.5, 1.32],
    walls: [
      [0, 0.75, 0.26, 0.75],
      [0.74, 0.75, 1, 0.75],
    ],
  },
  // 10 — crosswind
  {
    hole: [0.8, 0.2],
    par: 2,
    start: [0.5, 1.34],
    walls: [[0.62, 0.42, 1, 0.42]],
    wind: [
      { ax: -0.7, ay: 0, rect: [0, 0.95, 1, 0.2] },
      { ax: 0.7, ay: 0, rect: [0, 0.55, 1, 0.2] },
    ],
  },
  // 11 — bank shot
  {
    hole: [0.84, 1.32],
    par: 2,
    start: [0.16, 1.32],
    walls: [
      [0.5, 1.5, 0.5, 0.42],
      [0, 0.22, 0.22, 0],
      [0.78, 0, 1, 0.22],
    ],
  },
  // 12 — tunnel
  {
    hole: [0.5, 0.2],
    par: 2,
    portals: [{ a: [0.85, 1.05], b: [0.15, 0.45] }],
    start: [0.2, 1.32],
    walls: [[0, 0.75, 1, 0.75]],
  },
  // 13 — sliding gate
  {
    hole: [0.5, 0.2],
    par: 2,
    sliders: [{ move: 0.34, period: 3.2, wall: [0.32, 0.75, 0.48, 0.75] }],
    start: [0.5, 1.32],
    walls: [
      [0, 0.75, 0.28, 0.75],
      [0.86, 0.75, 1, 0.75],
      [0.4, 0.42, 0.6, 0.42],
    ],
  },
  // 14 — island
  {
    hole: [0.5, 0.42],
    par: 2,
    sand: [[0.36, 0.3, 0.28, 0.26]],
    start: [0.5, 1.34],
    water: [
      [0.1, 0.14, 0.8, 0.1],
      [0.1, 0.24, 0.16, 0.42],
      [0.74, 0.24, 0.16, 0.42],
      [0.26, 0.76, 0.48, 0.1],
    ],
  },
  // 15 — headwind over water
  {
    hole: [0.2, 0.18],
    par: 2,
    start: [0.8, 1.34],
    walls: [[0.2, 0.42, 0.5, 0.42]],
    water: [[0, 0.62, 0.55, 0.2]],
    wind: [{ ax: -0.45, ay: 0.3, rect: [0.55, 0.45, 0.45, 0.5] }],
  },
  // 16 — two propellers
  {
    hole: [0.82, 0.18],
    par: 3,
    spinners: [
      { len: 0.34, speed: 1.8, x: 0.26, y: 0.98 },
      { len: 0.34, speed: -1.8, x: 0.74, y: 0.52 },
    ],
    start: [0.2, 1.34],
    walls: [
      [0.5, 0.98, 1, 0.98],
      [0, 0.52, 0.5, 0.52],
    ],
  },
  // 17 — tunnel into the pinball room
  {
    bumpers: [
      [0.32, 0.5, 0.05],
      [0.62, 0.42, 0.05],
      [0.46, 0.24, 0.05],
    ],
    hole: [0.84, 0.16],
    par: 3,
    portals: [{ a: [0.5, 0.92], b: [0.14, 0.62] }],
    start: [0.5, 1.36],
    walls: [
      [0, 0.75, 1, 0.75],
      [0.34, 1.08, 0.66, 1.08],
    ],
  },
  // 18 — the long approach
  {
    bumpers: [[0.5, 0.36, 0.05]],
    hole: [0.5, 0.14],
    par: 3,
    sand: [[0.02, 0.22, 0.26, 0.16]],
    sliders: [{ move: 0.3, period: 3.6, wall: [0.36, 0.62, 0.56, 0.62] }],
    spinners: [{ len: 0.3, speed: 1.5, x: 0.68, y: 1.0 }],
    start: [0.2, 1.36],
    walls: [
      [0, 1.0, 0.48, 1.0],
      [0.88, 1.0, 1, 1.0],
      [0, 0.62, 0.3, 0.62],
      [0.9, 0.62, 1, 0.62],
    ],
    water: [[0.02, 0.72, 0.3, 0.16]],
  },
  // 19–90
  ...MORE_HOLES,
];
