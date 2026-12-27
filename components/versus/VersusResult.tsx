import GameResult from "@/components/GameResult";
import { MatchResult } from "@/components/multiplayer";
import type { GameLook } from "@/constants/GameLooks";
import { useTranslation } from "@/hooks/useTranslation";
import type { Versus } from "./useVersus";

interface Props {
  look: GameLook;
  onRematch: () => void;
  /** Plural base of the points in a match of two people. */
  unit?: "mpPoints" | "mpWinsLabel";
  versus: Versus;
}

/** Result of a game started from `VersusMenu`. */
export default function VersusResult({
  look,
  onRematch,
  unit = "mpWinsLabel",
  versus,
}: Props) {
  const { t, tn } = useTranslation();
  const { begin, bot, outcome, players } = versus;
  if (!outcome) {
    return null;
  }
  const { progress, scores, subtitle, winner } = outcome;
  if (!bot) {
    return (
      <MatchResult
        onChangePlayers={() => begin(null)}
        onRematch={onRematch}
        progress={progress}
        scoreLabel={(n) => tn(unit, n)}
        standings={players.map((player, i) => ({ player, score: scores[i] }))}
        subtitle={subtitle}
        winnerIndex={winner}
      />
    );
  }
  let title = t("mpDraw");
  if (winner !== null) {
    title = t(winner === 0 ? "youWin" : "vsComputerWon");
  }
  return (
    <GameResult
      badge={{
        color: look.color,
        icon: winner === 1 ? "hardware-chip" : "trophy",
      }}
      best={progress.best}
      isNewBest={progress.isNewBest}
      last={progress.previousLast}
      onPlayAgain={onRematch}
      onQuit={() => begin(null)}
      score={progress.last}
      streak={progress.currentStreak}
      subtitle={subtitle}
      title={title}
    />
  );
}
