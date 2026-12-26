import { createContext, useCallback, useContext } from "react";

import { dailyRandom } from "@/utils/daily";

const DailyContext = createContext<number | null>(null);

/** Set by the game host when a game is opened as the daily game. */
export const DailyProvider = DailyContext.Provider;

/** Number of the daily game being played, or null in normal play. */
export function useDailyNumber(): number | null {
  return useContext(DailyContext);
}

/**
 * Returns a function that gives a fresh random generator for one new game:
 * the day's own numbers (always from the start, so a replay is the same
 * level) in the daily game, `Math.random` otherwise.
 */
export function useDailyRandom(gameId: string): () => () => number {
  const day = useDailyNumber();
  return useCallback(
    () => (day === null ? Math.random : dailyRandom(gameId, day)),
    [day, gameId]
  );
}
