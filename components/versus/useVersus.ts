import { useState } from "react";

import { type MatchPlayer, useMatchPlayers } from "@/hooks/useMatchPlayers";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";
import { recordMatch } from "@/utils/multiplayerScoring";

import type { Opponent } from "./VersusMenu";

/** Points recorded for beating the computer; a draw is worth 50. */
export const LEVEL_POINTS = { easy: 100, hard: 300, medium: 200 } as const;
const DRAW_POINTS = 50;

export interface VersusOutcome {
  progress: GameProgressUpdate;
  /** Points per seat, shown in a match of two people. */
  scores: readonly [number, number];
  /** Extra line under the headline, e.g. "Checkmate". */
  subtitle?: string;
  winner: 0 | 1 | null;
}

/**
 * Seats, names and result of a game against the computer or a second person.
 * Seat 0 is always the owner of the phone.
 */
export function useVersus(gameId: string) {
  const { t } = useTranslation();
  const updateProgress = useGameStore((s) => s.updateProgress);
  const people = useMatchPlayers(2);
  const [opponent, setOpponent] = useState<Opponent | null>(null);
  const [outcome, setOutcome] = useState<VersusOutcome | null>(null);

  const bot = opponent === null || opponent === "friend" ? null : opponent;
  const players: MatchPlayer[] = bot
    ? [
        { ...people[0], name: t("vsYou") },
        { ...people[1], name: t("vsComputer") },
      ]
    : people;

  /** Records the finished game; call it exactly once per game. */
  const finish = (
    winner: 0 | 1 | null,
    {
      scores = [winner === 0 ? 1 : 0, winner === 1 ? 1 : 0],
      subtitle,
    }: { scores?: readonly [number, number]; subtitle?: string } = {}
  ) => {
    let progress: GameProgressUpdate;
    if (bot) {
      let points = 0;
      if (winner === 0) {
        points = LEVEL_POINTS[bot];
      } else if (winner === null) {
        points = DRAW_POINTS;
      }
      progress = updateProgress(gameId, points, { won: winner === 0 });
    } else {
      progress = recordMatch(
        gameId,
        scores.map((score) => ({ score }))
      );
    }
    setOutcome({ progress, scores, subtitle, winner });
  };

  /** Starts a new game; null goes back to the menu. */
  const begin = (next: Opponent | null) => {
    setOutcome(null);
    setOpponent(next);
  };

  /** "Your turn" / "The computer is thinking…" / "Ana's turn". */
  const turnLabel = (seat: 0 | 1) => {
    if (!bot) {
      return t("mpTurn", { player: players[seat].name });
    }
    return t(seat === 0 ? "vsYourTurn" : "vsComputerTurn");
  };

  return { begin, bot, finish, opponent, outcome, players, turnLabel };
}

export type Versus = ReturnType<typeof useVersus>;
