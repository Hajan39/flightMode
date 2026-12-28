import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
} from "react";

import { useDailyStore } from "@/store/useDailyStore";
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

/**
 * Keeps an unfinished daily game, so leaving it is not a second try. `game`
 * is everything needed to go on (plain JSON), or null while there is nothing
 * to keep (menu, result). `restore` gets it back when the game is opened
 * again the same day. Does nothing in normal play.
 *
 * Every change of `game` is written to storage: leave out what changes all
 * the time and round clocks with `savedSeconds`.
 */
export function useDailySave<T>(game: T | null, restore: (game: T) => void) {
  const day = useDailyNumber();
  const text = day === null || game === null ? null : JSON.stringify(game);

  const goOn = useEffectEvent(() => {
    const { attempt } = useDailyStore.getState();
    if (day !== null && attempt?.day === day) {
      restore(JSON.parse(attempt.state) as T);
    }
  });
  // Before the first paint, so the start screen does not flash.
  useLayoutEffect(() => goOn(), []);

  useEffect(() => {
    if (day !== null && text !== null) {
      useDailyStore.getState().saveAttempt(day, text);
    }
  }, [day, text]);
}

/** Clock of a saved game: written every five seconds, not every second. */
export const savedSeconds = (seconds: number) => seconds - (seconds % 5);
