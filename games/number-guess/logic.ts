// Pure number-guess logic: marks, the secret number and scoring.
import type { LetterState } from "@/games/word-guess/logic";

export const ATTEMPTS = 6;
export const DIGIT_OPTIONS = [4, 5, 6] as const;
export type DigitCount = (typeof DIGIT_OPTIONS)[number];
/** The daily game always uses this length. */
export const DAILY_DIGITS: DigitCount = 5;

/** Green / yellow / grey marks; a repeated digit is marked only as often as it occurs. */
export function markGuess(guess: string, secret: string): LetterState[] {
  const states: LetterState[] = [...guess].map((d, i) =>
    d === secret[i] ? "correct" : "absent"
  );
  const left = [...secret].filter((d, i) => d !== guess[i]);
  [...guess].forEach((d, i) => {
    const at = left.indexOf(d);
    if (states[i] === "absent" && at !== -1) {
      states[i] = "present";
      left.splice(at, 1);
    }
  });
  return states;
}

/** Is the secret bigger or smaller than the guess? */
export function direction(
  guess: string,
  secret: string
): "higher" | "lower" | "equal" {
  if (guess === secret) {
    return "equal";
  }
  return Number(secret) > Number(guess) ? "higher" : "lower";
}

/** A number of `digits` digits that never starts with 0. */
export function pickSecret(digits: DigitCount, rng: () => number): string {
  const low = 10 ** (digits - 1);
  return String(low + Math.floor(rng() * 9 * low));
}

/**
 * The secret of daily game `day`: steps through all 90 000 five-digit numbers
 * in a fixed mixed order, so none repeats before every one was used.
 */
export function dailySecret(day: number): string {
  const count = 90_000;
  const step = 61_813; // shares no factor with 90 000
  return String(10_000 + ((((day * step) % count) + count) % count));
}

/** Longer numbers are worth more; each extra attempt costs 12 %. */
export function scoreFor(digits: DigitCount, attempt: number): number {
  const base = { 4: 600, 5: 800, 6: 1000 }[digits];
  return Math.round(base * (1 - attempt * 0.12));
}
