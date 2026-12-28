// Designs holes 19–90 of Mini Golf (needs Node 22.18+, about a minute):
//
//   node scripts/build-golf-holes.mjs
//
// Every candidate comes from a seed and one of the templates below, then a
// solver plays it. Kept are holes that can be finished but are not trivial;
// par is the fewest shots found + 1 (+ 2 on hard ones). Writes games/mini-golf/moreHoles.ts and
// the solutions that __tests__/miniGolf.test.ts replays. Run it again after a
// change of the physics in logic.ts (people's stars stay with the numbers).
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";

import {
  advance,
  FIELD_H,
  newState,
  PORTAL_R,
  SLOPE_R,
  shoot,
  WALL_R,
} from "../games/mini-golf/logic.ts";

const COUNT = 72;
const CANDIDATES = 390;
const OUT = "games/mini-golf/moreHoles.ts";
const SOLUTIONS = "__tests__/helpers/golfSolutions.json";

function generator(seed) {
  let a = seed * 2_654_435_761;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const round = (v) => Math.round(v * 100) / 100;

/** Random helpers around one generator. */
function dice(rng) {
  const real = (a, b) => round(a + (b - a) * rng());
  const int = (a, b) => a + Math.floor(rng() * (b - a + 1));
  return {
    int,
    pick: (list) => list[int(0, list.length - 1)],
    real,
    sign: () => (rng() < 0.5 ? -1 : 1),
    /** Points in a box that keep `gap` from each other. */
    spots(n, [x1, y1, x2, y2], gap) {
      const out = [];
      for (let tries = 0; tries < 200 && out.length < n; tries += 1) {
        const p = [real(x1, x2), real(y1, y2)];
        if (out.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= gap)) {
          out.push(p);
        }
      }
      return out;
    },
  };
}

const empty = () => ({
  bumpers: [],
  hole: [0.5, 0.18],
  ice: [],
  par: 2,
  portals: [],
  sand: [],
  sliders: [],
  spinners: [],
  start: [0.5, 1.36],
  walls: [],
  water: [],
  wind: [],
});

/** Wall across the field with an opening from `x` to `x + w`. */
function gapWall(h, y, x, w) {
  if (x > 0.03) {
    h.walls.push([0, y, round(x), y]);
  }
  if (x + w < 0.97) {
    h.walls.push([round(x + w), y, 1, y]);
  }
}

/** One obstacle over the whole width at height `y`. */
const BANDS = {
  bridge(h, d, y) {
    const w = d.real(0.2, 0.3);
    const x = d.real(0.08, 0.92 - w);
    h.water.push([0, round(y - 0.08), x, 0.16]);
    h.water.push([round(x + w), round(y - 0.08), round(1 - x - w), 0.16]);
  },
  bumpers(h, d, y) {
    const shift = d.real(0.1, 0.22);
    for (let x = shift; x < 0.95; x += 0.27) {
      h.bumpers.push([round(x), round(y + d.real(-0.04, 0.04)), 0.05]);
    }
  },
  gate(h, d, y) {
    const w = 0.48;
    const x = d.real(0.06, 0.94 - w);
    gapWall(h, y, x, w);
    h.sliders.push({
      move: 0.28,
      period: d.real(2.6, 4),
      wall: [round(x + 0.03), y, round(x + 0.19), y],
    });
  },
  ice(h, _d, y) {
    h.ice.push([0, round(y - 0.12), 1, 0.24]);
  },
  mill(h, d, y) {
    const x = d.real(0.24, 0.76);
    gapWall(h, y, x - 0.21, 0.42);
    h.spinners.push({
      len: 0.32,
      speed: round(d.sign() * d.real(1.2, 2.2)),
      x,
      y,
    });
  },
  opening(h, d, y) {
    const w = d.real(0.24, 0.36);
    gapWall(h, y, d.pick([0, 1 - w, d.real(0.1, 0.9 - w)]), w);
  },
  sand(h, d, y) {
    const w = d.real(0.3, 0.42);
    const x = d.real(0.02, 0.2);
    h.sand.push([x, round(y - 0.07), w, 0.14]);
    h.sand.push([round(x + w + 0.18), round(y - 0.05), 0.24, 0.14]);
  },
  wind(h, d, y) {
    h.wind.push({
      ax: round(d.sign() * d.real(0.4, 0.75)),
      ay: 0,
      rect: [0, round(y - 0.1), 1, 0.2],
    });
  },
};

const TEMPLATES = {
  corridors(h, d) {
    const [a, b] = [d.real(0.3, 0.36), d.real(0.64, 0.7)];
    h.start = [round(a / 2), 1.36];
    h.walls.push([a, FIELD_H, a, d.real(0.3, 0.46)]);
    h.walls.push([b, 0, b, d.real(1.04, 1.2)]);
    h.hole = [round((1 + b) / 2), d.real(0.2, 0.9)];
    if (d.int(0, 1)) {
      h.sand.push([round(a + 0.05), d.real(0.6, 0.8), 0.18, 0.16]);
    } else {
      h.bumpers.push([round((a + b) / 2), d.real(0.6, 0.9), 0.045]);
    }
  },
  diagonals(h, d) {
    for (const [x, y] of d.spots(d.int(4, 6), [0.18, 0.44, 0.82, 1.14], 0.3)) {
      const tilt = d.pick([-1, 1]) * d.real(0.05, 0.1);
      const half = d.real(0.09, 0.13);
      h.walls.push([
        round(x - half),
        round(y - tilt),
        round(x + half),
        round(y + tilt),
      ]);
    }
  },
  frozen(h, d) {
    h.ice.push([0, 0.36, 1, 0.8]);
    for (const [x, y] of d.spots(d.int(2, 4), [0.2, 0.46, 0.8, 1.08], 0.28)) {
      const half = d.real(0.1, 0.16);
      h.walls.push(
        d.int(0, 1)
          ? [round(x - half), y, round(x + half), y]
          : [x, round(y - half), x, round(y + half)]
      );
    }
  },
  garden(h, d) {
    for (const [x, y] of d.spots(d.int(3, 5), [0.2, 0.48, 0.8, 1.12], 0.34)) {
      h.spinners.push({
        len: d.real(0.2, 0.28),
        speed: round(d.sign() * d.real(1, 2.4)),
        x,
        y,
      });
    }
  },
  gates(h, d) {
    BANDS.gate(h, d, 1.02);
    BANDS.gate(h, d, 0.72);
    if (d.int(0, 1)) {
      BANDS.gate(h, d, 0.42);
    }
  },
  island(h, d) {
    const [x, y] = [d.real(0.36, 0.64), d.real(0.42, 0.6)];
    h.hole = [x, y];
    const side = d.pick(["left", "right", "top"]);
    const [l, r, t] = [round(x - 0.3), round(x + 0.18), round(y - 0.3)];
    if (side !== "left") {
      h.water.push([l, round(y - 0.18), 0.12, 0.4]);
    }
    if (side !== "right") {
      h.water.push([r, round(y - 0.18), 0.12, 0.4]);
    }
    if (side !== "top") {
      h.water.push([l, t, 0.6, 0.12]);
    }
    h.water.push([round(x - 0.18), round(y + 0.18), 0.36, 0.12]);
    if (d.int(0, 1)) {
      h.walls.push([0.3, 1.12, 0.7, 1.12]);
    }
  },
  mills(h, d) {
    BANDS.mill(h, d, 1.02);
    BANDS.mill(h, d, 0.7);
    if (d.int(0, 1)) {
      BANDS.mill(h, d, 0.4);
    }
  },
  mix(h, d) {
    const names = Object.keys(BANDS);
    const ys = d.pick([
      [1.06, 0.74, 0.44],
      [1.0, 0.56],
      [1.08, 0.86, 0.62, 0.42],
    ]);
    for (const y of ys) {
      const [name] = names.splice(d.int(0, names.length - 1), 1);
      BANDS[name](h, d, y);
    }
  },
  pinball(h, d) {
    for (const [x, y] of d.spots(d.int(7, 11), [0.12, 0.4, 0.88, 1.16], 0.21)) {
      h.bumpers.push([x, y, d.real(0.04, 0.065)]);
    }
  },
  rivers(h, d) {
    BANDS.bridge(h, d, 0.98);
    BANDS.bridge(h, d, 0.52);
    if (d.int(0, 1)) {
      h.wind.push({
        ax: round(d.sign() * d.real(0.3, 0.5)),
        ay: 0,
        rect: [0, 0.64, 1, 0.22],
      });
    }
  },
  storm(h, d) {
    const way = d.sign();
    h.wind.push(
      { ax: round(way * d.real(0.4, 0.8)), ay: 0, rect: [0, 1.0, 1, 0.18] },
      { ax: round(-way * d.real(0.4, 0.8)), ay: 0, rect: [0, 0.7, 1, 0.18] },
      { ax: 0, ay: d.real(0.15, 0.4), rect: [0, 0.4, 1, 0.18] }
    );
    BANDS.opening(h, d, 0.93);
    BANDS.opening(h, d, 0.63);
  },
  tunnels(h, d) {
    h.walls.push([0, 1.0, 1, 1.0], [0, 0.52, 1, 0.52]);
    const [a, b] = d.pick([
      [0.15, 0.85],
      [0.85, 0.15],
    ]);
    h.portals.push(
      { a: [a, d.real(1.1, 1.2)], b: [d.pick([a, b]), 0.88] },
      { a: [d.real(0.3, 0.7), 0.66], b: [d.pick([a, b]), 0.4] }
    );
    if (d.int(0, 1)) {
      h.bumpers.push([d.real(0.35, 0.65), 0.82, 0.05]);
    } else {
      h.spinners.push({ len: 0.24, speed: 1.6, x: 0.5, y: 0.8 });
    }
  },
  zigzag(h, d) {
    const n = d.int(3, 4);
    const from = d.int(0, 1);
    for (let i = 0; i < n; i += 1) {
      const y = round(1.14 - (i * 0.76) / (n - 1));
      const length = d.real(0.52, 0.68);
      h.walls.push(
        (i + from) % 2 ? [0, y, length, y] : [round(1 - length), y, 1, y]
      );
    }
  },
};
const NAMES = Object.keys(TEMPLATES);

/* ----------------------------------------------------------- validation */

const toSegment = ([px, py], [x1, y1, x2, y2]) => {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const k = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1);
  const c = Math.max(0, Math.min(1, k));
  return Math.hypot(px - x1 - c * dx, py - y1 - c * dy);
};
const toRect = ([px, py], [x, y, w, h]) =>
  Math.hypot(Math.max(x - px, 0, px - x - w), Math.max(y - py, 0, py - y - h));

/** Nothing may stand on the tee, on the dip of the hole or in a tunnel. */
function clear(h) {
  const solid = (p) =>
    Math.min(
      ...h.walls.map((w) => toSegment(p, w) - WALL_R),
      ...h.sliders.map(
        ({ move, wall: [x1, y1, x2, y2] }) =>
          toSegment(p, [x1, y1, x2 + move, y2]) - WALL_R
      ),
      ...h.spinners.map((s) => Math.hypot(p[0] - s.x, p[1] - s.y) - s.len / 2),
      ...h.bumpers.map(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) - r),
      9
    );
  const wet = (p) => Math.min(...h.water.map((r) => toRect(p, r)), 9);
  const mouths = h.portals.flatMap((p) => [p.a, p.b]);
  const far = (p, gap) =>
    mouths.every((m) => Math.hypot(m[0] - p[0], m[1] - p[1]) > gap);
  return (
    solid(h.start) > 0.05 &&
    solid(h.hole) > SLOPE_R &&
    wet(h.start) > 0.05 &&
    wet(h.hole) > SLOPE_R - 0.05 &&
    far(h.start, 0.12) &&
    far(h.hole, 0.17) &&
    mouths.every((m) => solid(m) > PORTAL_R && wet(m) > PORTAL_R)
  );
}

function design(seed) {
  const d = dice(generator(seed));
  const name = NAMES[seed % NAMES.length];
  const h = empty();
  h.start = [d.real(0.14, 0.86), 1.36];
  h.hole = [d.real(0.14, 0.86), d.real(0.14, 0.22)];
  TEMPLATES[name](h, d);
  return clear(h) ? { h, name } : null;
}

/* --------------------------------------------------------------- solver */

function play(h, from, angle, power) {
  let s = shoot(from, angle, power);
  for (let i = 0; i < 400 && s.moving; i += 1) {
    s = advance(h, s, 24).state;
  }
  return s.moving ? null : s;
}

/** All shots of a fan; sunk ones and where the others came to rest. */
function fan(h, from, angles, powers) {
  const sunk = [];
  const rests = [];
  for (let i = 0; i < angles; i += 1) {
    const angle = Math.round((i * 2 * Math.PI * 1000) / angles) / 1000;
    for (const power of powers) {
      const s = play(h, from, angle, power);
      if (s?.sunk) {
        sunk.push([angle, power]);
      } else if (s && s.strokes === from.strokes + 1) {
        rests.push({ s, shot: [angle, power] });
      }
    }
  }
  return { rests, sunk };
}

/** Rests in different places, those nearest to the hole first. */
function distinct(h, list, seen) {
  const near = ({ s }) => Math.hypot(s.x - h.hole[0], s.y - h.hole[1]);
  return list
    .sort((a, b) => near(a) - near(b))
    .filter(({ s }) => {
      const cell = `${Math.round(s.x / 0.1)}/${Math.round(s.y / 0.1)}`;
      return !seen.has(cell) && seen.add(cell);
    })
    .slice(0, 26);
}

/** { shots, share } with the fewest shots found, or null. */
function solve(h) {
  const start = newState(h);
  const first = fan(h, start, 120, [0.5, 0.7, 0.85, 1]);
  if (first.sunk.length > 0) {
    return { share: first.sunk.length / 480, shots: [first.sunk[0]] };
  }
  const seen = new Set();
  let level = distinct(h, first.rests, seen).map((r) => ({
    s: r.s,
    shots: [r.shot],
  }));
  for (let depth = 2; depth <= 3; depth += 1) {
    const next = [];
    let hits = 0;
    let shots = null;
    for (const node of level) {
      const { rests, sunk } = fan(h, node.s, 48, [0.45, 0.7, 1]);
      hits += sunk.length;
      if (sunk.length > 0) {
        shots ??= [...node.shots, sunk[0]];
      }
      if (depth < 3) {
        next.push(
          ...rests.map((r) => ({ s: r.s, shots: [...node.shots, r.shot] }))
        );
      }
    }
    if (shots) {
      return { share: hits / (level.length * 144), shots };
    }
    level = distinct(h, next, seen);
  }
  return null;
}

function judge(seed) {
  const made = design(seed);
  const found = made && solve(made.h);
  if (!found) {
    return null;
  }
  const { share, shots } = found;
  // Too easy, or the one lucky shot nobody would find.
  if (shots.length === 1 && (share > 0.04 || share < 0.004)) {
    return null;
  }
  if (shots.length > 1 && share < 0.002) {
    return null;
  }
  const h = Object.fromEntries(
    Object.entries(made.h).filter(([, v]) => !Array.isArray(v) || v.length > 0)
  );
  // One more where the good shot is hard to find.
  h.par = shots.length + (share < 0.01 ? 2 : 1);
  return {
    h,
    hard: shots.length - Math.log10(share) / 2,
    name: made.name,
    seed,
    shots,
  };
}

/* ----------------------------------------------------------------- main */

/** Easier holes first; the same template never twice within four holes. */
function arrange(pool) {
  // First one of every template, then the second one of each, and so on.
  const used = {};
  const ranked = [...pool]
    .sort((a, b) => a.seed - b.seed)
    .map((p) => {
      used[p.name] = (used[p.name] ?? 0) + 1;
      return { ...p, rank: used[p.name] };
    });
  const left = ranked
    .sort((a, b) => a.rank - b.rank || a.seed - b.seed)
    .slice(0, COUNT)
    .sort((a, b) => a.hard - b.hard);
  const out = [];
  while (left.length > 0) {
    const recent = out.slice(-3).map((p) => p.name);
    const i = left.findIndex((p) => !recent.includes(p.name));
    out.push(...left.splice(Math.max(0, i), 1));
  }
  return out;
}

if (isMainThread) {
  const workers = availableParallelism();
  const results = await Promise.all(
    Array.from(
      { length: workers },
      (_, index) =>
        new Promise((done, fail) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { index, workers },
          });
          w.on("message", done);
          w.on("error", fail);
        })
    )
  );
  const pool = results.flat();
  const holes = arrange(pool);
  if (holes.length < COUNT) {
    throw new Error(`only ${holes.length} good holes, raise CANDIDATES`);
  }
  writeFileSync(
    OUT,
    `import type { Hole } from "./logic";

/** Holes 19–${18 + COUNT}. Generated by scripts/build-golf-holes.mjs — do not edit. */
export const MORE_HOLES: readonly Hole[] = ${JSON.stringify(holes.map((p) => p.h))};
`
  );
  writeFileSync(SOLUTIONS, JSON.stringify(holes.map((p) => p.shots)));
  execFileSync("npx", ["biome", "check", "--write", OUT, SOLUTIONS]);
  const count = (list) => {
    const all = {};
    for (const k of list) {
      all[k] = (all[k] ?? 0) + 1;
    }
    return JSON.stringify(all);
  };
  console.log(`${pool.length} good of ${CANDIDATES}, kept ${holes.length}`);
  console.log(`par ${count(holes.map((p) => p.h.par))}`);
  console.log(count(holes.map((p) => p.name)));
} else {
  const { index, workers } = workerData;
  const good = [];
  for (let seed = index + 1; seed <= CANDIDATES; seed += workers) {
    const result = judge(seed);
    if (result) {
      good.push(result);
    }
  }
  parentPort.postMessage(good);
}
