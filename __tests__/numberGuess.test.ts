import {
  dailySecret,
  direction,
  markGuess,
  pickSecret,
  scoreFor,
} from "@/games/number-guess/logic";
import { seededRandom } from "@/utils/daily";

const c = "correct";
const p = "present";
const a = "absent";
const NO_LEADING_ZERO = /^[1-9]\d+$/;

describe("number guess", () => {
  it.each([
    ["1234", "1234", [c, c, c, c]],
    ["4321", "1234", [p, p, p, p]],
    ["1555", "1234", [c, a, a, a]],
    // A repeated digit is marked only as often as the secret has it.
    ["5515", "1545", [p, c, p, c].map((s, i) => (i === 0 ? a : s))],
    ["1122", "2211", [p, p, p, p]],
    ["99919", "19999", [p, c, c, p, c]],
  ])("marks %s against %s", (guess, secret, marks) => {
    expect(markGuess(guess, secret)).toEqual(marks);
  });

  it("points to the secret", () => {
    expect(direction("2000", "3000")).toBe("higher");
    expect(direction("3000", "2999")).toBe("lower");
    expect(direction("3000", "3000")).toBe("equal");
  });

  it("secrets have the right length and never start with 0", () => {
    const rng = seededRandom(1);
    for (const n of [4, 5, 6] as const) {
      expect(pickSecret(n, () => 0)).toHaveLength(n);
      expect(pickSecret(n, () => 0.999_999_9)).toHaveLength(n);
      for (let i = 0; i < 200; i += 1) {
        expect(pickSecret(n, rng)).toMatch(NO_LEADING_ZERO);
      }
    }
    expect(dailySecret(-3)).toHaveLength(5);
  });

  it("a careful player finds the number nearly always", () => {
    const rng = seededRandom(5);
    const all = Array.from({ length: 9000 }, (_, i) => String(1000 + i));
    let solved = 0;
    for (let game = 0; game < 60; game += 1) {
      const secret = pickSecret(4, rng);
      let left = all;
      for (let i = 0; i < 6; i += 1) {
        const guess = left[Math.floor(rng() * left.length)];
        if (guess === secret) {
          solved += 1;
          break;
        }
        const marks = markGuess(guess, secret).join();
        const dir = direction(guess, secret);
        left = left.filter(
          (n) =>
            direction(guess, n) === dir && markGuess(guess, n).join() === marks
        );
      }
    }
    expect(solved).toBeGreaterThanOrEqual(57);
  });

  it("fewer tries and more digits give more points", () => {
    expect(scoreFor(6, 0)).toBe(1000);
    expect(scoreFor(4, 0)).toBe(600);
    expect(scoreFor(5, 1)).toBeLessThan(scoreFor(5, 0));
    expect(scoreFor(4, 5)).toBeGreaterThan(0);
  });
});
