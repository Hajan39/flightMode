import { dailyChallengeGames } from "@/data/games";
import { mapPlaces } from "@/data/mapPlaces";
import { pickPlaces } from "@/games/map-pin/logic";
import { generateHole } from "@/games/mini-golf/logic";
import { dailySecret } from "@/games/number-guess/logic";
import { transformPuzzle } from "@/games/sudoku/logic";
import { PUZZLES } from "@/games/sudoku/puzzles";
import {
  DAILY_GAMES,
  dailyGameId,
  dailyNumber,
  dailyRandom,
} from "@/utils/daily";

const TEN_YEARS = 3650;
const days = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const sudokuOf = (day: number) => {
  const random = dailyRandom("sudoku", day);
  const pool = PUZZLES.filter((p) => p.difficulty === "medium");
  return transformPuzzle(
    pool[Math.floor(random() * pool.length)],
    random
  ).clues.join("");
};
const placesOf = (day: number) =>
  pickPlaces(mapPlaces, "world", dailyRandom("map-pin", day))
    .map((p) => p.id)
    .join(",");
const holeOf = (day: number) =>
  JSON.stringify(generateHole(dailyRandom("mini-golf", day)));

describe("daily game schedule", () => {
  it("numbers calendar days, whatever the time of day", () => {
    expect(dailyNumber(new Date(2026, 11, 27, 0, 0))).toBe(1);
    expect(dailyNumber(new Date(2026, 11, 27, 23, 59))).toBe(1);
    expect(dailyNumber(new Date(2026, 11, 28, 0, 0))).toBe(2);
    expect(dailyNumber(new Date(2027, 11, 27, 12, 0))).toBe(366);
  });

  it("gives a game to every day, also when the clock is set to the past", () => {
    expect(days(8).map(dailyGameId)).toEqual([...DAILY_GAMES, DAILY_GAMES[0]]);
    expect(dailyGameId(0)).toBe(DAILY_GAMES.at(-1));
    expect(dailyGameId(-6)).toBe(DAILY_GAMES[0]);
  });

  it("matches the games flagged in the registry", () => {
    expect(dailyChallengeGames.map((g) => g.id).sort()).toEqual(
      [...DAILY_GAMES].sort()
    );
  });
});

describe("daily levels", () => {
  // If this fails, phones on different app versions would get different
  // levels on the same day. Change the values only on purpose.
  it("stay the same in every app version", () => {
    const random = dailyRandom("mini-golf", 1);
    expect([random(), random(), random()]).toEqual([
      0.913_619_918_515_905_7, 0.587_281_696_265_563_4, 0.317_481_341_538_950_8,
    ]);
    expect(holeOf(1)).toBe(
      '{"bumpers":[],"hole":[0.566,0.132],"ice":[[0.107,0.27,0.37,0.09]],"par":3,"sand":[],"spinners":[],"start":[0.79,1.38],"walls":[[0,1.024,0.058,1.024],[0.318,1.024,1,1.024],[0,0.502,0.218,0.502],[0.478,0.502,1,0.502],[0.40700000000000003,0.825,0.647,0.7010000000000001]],"wind":[]}'
    );
    expect(dailySecret(2)).toBe("43626");
    expect(sudokuOf(3)).toBe(
      "025090003800030001091600050000400060089060005046020009062080007900010002013500080"
    );
    expect(placesOf(4)).toBe(
      "bangkok,perth,anchorage,ljubljana,easter-island,athens,miami,lagos"
    );
  });

  it.each([
    ["mini-golf", holeOf],
    ["number-guess", dailySecret],
    ["map-pin", placesOf],
    ["sudoku", sudokuOf],
  ] as const)("%s never repeats within ten years", (_id, levelOf) => {
    const levels = days(TEN_YEARS).map(levelOf);
    expect(new Set(levels).size).toBe(TEN_YEARS);
  });

  it("differ between games on the same day", () => {
    expect(dailyRandom("sudoku", 5)()).not.toBe(dailyRandom("mahjong", 5)());
  });
});
