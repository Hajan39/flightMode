/**
 * The daily game: one game with one level that is the same for everybody on
 * the same calendar day. Nothing is downloaded — the level is generated from
 * the date alone, so two phones in flight mode still get the same one.
 *
 * Changing anything that feeds a daily level (this file, `generateHole`, the
 * order of `mapPlaces`, the Sudoku bank …) gives phones with different app
 * versions different levels on the same day. `__tests__/daily.test.ts` pins
 * the levels; update it only on purpose.
 */

/** One game a day, in this order. Each needs `useDailyRandom` in its setup. */
export const DAILY_GAMES = [
  "mini-golf",
  "number-guess",
  "sudoku",
  "map-pin",
  "cabin-lights",
  "mahjong",
  "sliding-puzzle",
] as const;

const DAY_MS = 86_400_000;
/** Daily game #1. */
const FIRST_DAY = Date.UTC(2026, 11, 27);

/**
 * Number of the daily game for `date`'s calendar day on this phone (not UTC:
 * "26 December" is the same game in Prague and in Tokyo).
 */
export function dailyNumber(date: Date): number {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((day - FIRST_DAY) / DAY_MS) + 1;
}

export function dailyGameId(day: number): (typeof DAILY_GAMES)[number] {
  const n = DAILY_GAMES.length;
  return DAILY_GAMES[(((day - 1) % n) + n) % n];
}

/** Seeded generator (mulberry32): integer maths only, equal on every engine. */
export function seededRandom(seed: number): () => number {
  let a = Math.trunc(seed);
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The random numbers of one game on one day, always from the beginning. */
export function dailyRandom(gameId: string, day: number): () => number {
  // FNV-1a over "gameId:day".
  let hash = 0x81_1c_9d_c5;
  for (const ch of `${gameId}:${day}`) {
    hash = Math.imul(hash ^ (ch.codePointAt(0) ?? 0), 0x01_00_01_93);
  }
  return seededRandom(hash);
}
