import {
  botThrow,
  fieldCentre,
  hitAt,
  isBust,
  NUMBERS,
  newDarts,
  nextTurn,
  sway,
  throwDart,
  turnOver,
} from "@/games/darts/logic";
import { seededRandom } from "@/utils/daily";

const hit = (value: number) => ({ label: String(value), value });

describe("dartboard", () => {
  it("scores the middle of every field", () => {
    for (const n of NUMBERS) {
      expect(hitAt(fieldCentre(n, 1))).toEqual({ label: String(n), value: n });
      expect(hitAt(fieldCentre(n, 2))).toEqual({
        label: `D${n}`,
        value: 2 * n,
      });
      expect(hitAt(fieldCentre(n, 3))).toEqual({
        label: `T${n}`,
        value: 3 * n,
      });
    }
    expect(NUMBERS.reduce((a, b) => a + b, 0)).toBe(210);
  });

  it("knows the bull, the left side and a miss", () => {
    expect(hitAt({ x: 0, y: 0 }).value).toBe(50);
    expect(hitAt({ x: 0.07, y: 0 }).value).toBe(25);
    expect(hitAt({ x: -0.8, y: 0 }).value).toBe(11);
    expect(hitAt({ x: 0.8, y: 0 }).value).toBe(6);
    expect(hitAt({ x: 0, y: 0.8 }).value).toBe(3);
    expect(hitAt({ x: 0.8, y: 0.8 }).value).toBe(0);
  });
});

describe("301", () => {
  it("three darts make a turn", () => {
    let s = newDarts();
    for (const v of [60, 20, 5]) {
      expect(turnOver(s)).toBe(false);
      s = throwDart(s, hit(v));
    }
    expect(s.left).toEqual([216, 301]);
    expect(turnOver(s)).toBe(true);
    expect(throwDart(s, hit(60))).toBe(s);
    expect(nextTurn(s)).toMatchObject({ darts: [], turn: 1, turnStart: 301 });
  });

  it("too many points lose the whole turn, exactly zero wins", () => {
    const start = { ...newDarts(), left: [40, 301] as const, turnStart: 40 };
    const bust = throwDart(throwDart(start, hit(20)), hit(25));
    expect([bust.left[0], isBust(bust), turnOver(bust)]).toEqual([
      40,
      true,
      true,
    ]);
    const won = throwDart(start, hit(40));
    expect([won.left[0], won.winner, turnOver(won)]).toEqual([0, 0, true]);
  });
});

describe("players", () => {
  it("the hand shakes more the longer the dart is held, within limits", () => {
    const worst = (from: number, to: number) => {
      let most = 0;
      for (let t = from; t < to; t += 0.01) {
        const p = sway(t, 1);
        most = Math.max(most, Math.hypot(p.x, p.y));
      }
      return most;
    };
    expect(worst(0, 0.6)).toBeLessThan(0.08);
    expect(worst(4, 20)).toBeGreaterThan(0.09);
    expect(worst(0, 60)).toBeLessThan(0.2);
  });

  it("better computers need fewer darts and always finish", () => {
    const average = (level: "easy" | "medium" | "hard") => {
      const random = seededRandom(2);
      let darts = 0;
      for (let game = 0; game < 60; game += 1) {
        let s = newDarts();
        while (s.winner === null) {
          s = throwDart(s, hitAt(botThrow(s.left[0], level, random)));
          darts += 1;
          if (s.winner === null && turnOver(s)) {
            s = { ...nextTurn(nextTurn(s)) };
          }
          if (darts > 60_000) {
            throw new Error("never finishes");
          }
        }
      }
      return darts / 60;
    };
    const [easy, medium, hard] = [
      average("easy"),
      average("medium"),
      average("hard"),
    ];
    expect(hard).toBeLessThan(medium);
    expect(medium).toBeLessThan(easy);
    expect(hard).toBeGreaterThan(12);
    expect(easy).toBeLessThan(70);
  });
});
