import {
  advance,
  BALL_R,
  ballsLeft,
  bestShot,
  botShot,
  endShot,
  isMoving,
  newMatch,
  newTable,
  preview,
  respotCue,
  shoot,
  soloScore,
  TABLE_H,
  TABLE_W,
  type Table,
  WIN_COUNT,
} from "@/games/pool/logic";
import { seededRandom } from "@/utils/daily";

const at = (x: number, y: number) => ({ potted: false, vx: 0, vy: 0, x, y });
const gone = { ...at(0, 0), potted: true };

function play(table: Table, angle: number, power: number) {
  let t = shoot(table, angle, power);
  const potted: number[] = [];
  for (let i = 0; i < 400 && isMoving(t); i += 1) {
    const step = advance(t, 12);
    t = step.table;
    potted.push(...step.events.potted);
  }
  return { potted, table: t };
}

describe("billiard table", () => {
  it("every shot comes to rest with separate balls on the table", () => {
    const random = seededRandom(5);
    for (let i = 0; i < 25; i += 1) {
      const { table } = play(newTable(random), random() * 2 * Math.PI, 1);
      expect(isMoving(table)).toBe(false);
      const live = table.filter((b) => !b.potted);
      for (const [k, b] of live.entries()) {
        expect(b.x).toBeGreaterThanOrEqual(BALL_R - 1e-3);
        expect(b.x).toBeLessThanOrEqual(TABLE_W - BALL_R + 1e-3);
        expect(b.y).toBeGreaterThanOrEqual(BALL_R - 1e-3);
        expect(b.y).toBeLessThanOrEqual(TABLE_H - BALL_R + 1e-3);
        for (const o of live.slice(k + 1)) {
          expect(Math.hypot(b.x - o.x, b.y - o.y)).toBeGreaterThan(BALL_R);
        }
      }
    }
  });

  it("the break moves the rack", () => {
    const before = newTable(seededRandom(1));
    const { table } = play(before, -Math.PI / 2, 1);
    const moved = table.filter(
      (b, i) =>
        b.potted || Math.hypot(b.x - before[i].x, b.y - before[i].y) > 0.1
    );
    expect(moved.length).toBeGreaterThan(6);
  });

  it("the preview shows what really happens", () => {
    const table = [at(0.5, 1.4), at(0.52, 0.9)];
    const p = preview(table, -Math.PI / 2);
    expect(Math.hypot(p.x - 0.52, p.y - 0.9)).toBeCloseTo(2 * BALL_R, 6);
    let t = shoot(table, -Math.PI / 2, 0.6);
    while (t[1].vx === 0 && t[1].vy === 0) {
      t = advance(t, 1).table;
    }
    const real = Math.atan2(t[1].vy, t[1].vx);
    expect(real).toBeCloseTo(
      Math.atan2(p.target?.dy ?? 0, p.target?.dx ?? 0),
      1
    );
    expect(preview([at(0.5, 1.4)], 0)).toMatchObject({
      target: null,
      x: 1 - BALL_R,
    });
  });

  it("a potted cue ball comes back on a free place", () => {
    const table = respotCue([gone, at(0.5, TABLE_H * 0.76)]);
    expect(table[0].potted).toBe(false);
    expect(
      Math.hypot(table[0].x - table[1].x, table[0].y - table[1].y)
    ).toBeGreaterThan(2 * BALL_R);
  });
});

describe("billiard match", () => {
  it("a pot keeps the turn, a miss or the white ball passes it", () => {
    const m = newMatch();
    expect(endShot(m, [3], false)).toEqual({
      points: [1, 0],
      shots: 1,
      turn: 0,
    });
    expect(endShot(m, [], false).turn).toBe(1);
    expect(endShot(m, [3, 0], false)).toMatchObject({
      points: [1, 0],
      turn: 1,
    });
    expect(endShot(m, [0], true)).toMatchObject({ shots: 2, turn: 0 });
  });

  it("fewer shots give more points", () => {
    expect([9, 14, 100].map(soloScore)).toEqual([1000, 800, 50]);
  });
});

describe("billiard computer", () => {
  it("pots an easy ball", () => {
    const table = [at(0.5, 1.2), at(0.2, 0.35)];
    const shot = bestShot(table);
    expect(shot).not.toBeNull();
    expect(play(table, shot?.angle ?? 0, shot?.power ?? 0).potted).toContain(1);
  });

  it("clears the table; better levels need fewer shots", () => {
    const shots = (level: "easy" | "hard") => {
      const random = seededRandom(8);
      let total = 0;
      for (let game = 0; game < 6; game += 1) {
        let table = newTable(random);
        for (; ballsLeft(table) > 0; total += 1) {
          if (total > 1500) {
            throw new Error("never clears the table");
          }
          const { angle, power } = botShot(table, level, random);
          table = respotCue(play(table, angle, power).table);
        }
      }
      return total / 6;
    };
    const [hard, easy] = [shots("hard"), shots("easy")];
    expect(hard).toBeLessThan(easy);
    expect(hard).toBeLessThan(25);
    expect(WIN_COUNT * 2).toBeGreaterThan(9);
  });
});
