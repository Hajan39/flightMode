import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState, View as RNView, StyleSheet } from "react-native";

import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameControls from "@/components/GameControls";
import { MatchResult, PlayerSetup } from "@/components/multiplayer";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Spacing } from "@/constants/Spacing";
import { TextStyle } from "@/constants/Typography";
import { useAutoPause } from "@/hooks/useAutoPause";
import { useHaptic } from "@/hooks/useHaptic";
import type { MatchPlayer } from "@/hooks/useMatchPlayers";
import { useTranslation } from "@/hooks/useTranslation";
import type { GameProgressUpdate } from "@/types/game";
import { getSoleWinnerIndex, recordMatch } from "@/utils/multiplayerScoring";
import { clearIntervalRef } from "@/utils/timerRefs";

import DuelPane, { type PaneStatus } from "./DuelPane";
import { DuelTouchArea, usePanePointerEvents } from "./DuelTouchArea";
import {
  type Challenge,
  type ColorId,
  colorAt,
  isMatchOver,
  MAX_ROUNDS,
  pickChallenges,
  resolveHold,
  type TouchAction,
} from "./logic";

const GAME_ID = "split-duel";
type Seat = 0 | 1;
type Phase = "setup" | "playing" | "done";
type RoundState = "idle" | "countdown" | "live" | "resolved";

const ROUND_TIMEOUT_MS = 8000;
const RESULT_PAUSE_MS = 1600;

/**
 * Split Duel — lay the phone flat between two players. The top half is
 * rotated 180° so each player has their own "screen"; both get identical
 * stimuli and the first correct reaction wins the round. Best of 5.
 */
export default function SplitDuelGame() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t, tn } = useTranslation();
  const haptic = useHaptic();

  const [players, setPlayers] = useState<MatchPlayer[]>([]);
  const [phase, setPhase] = useState<Phase>("setup");
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [roundState, setRoundState] = useState<RoundState>("idle");
  const [countdown, setCountdown] = useState(3);
  const [wins, setWins] = useState<[number, number]>([0, 0]);
  const [roundWinner, setRoundWinner] = useState<Seat | "tie" | null>(null);
  const [discColor, setDiscColor] = useState<ColorId | null>(null);
  const [greenOn, setGreenOn] = useState(false);
  const [holdMs, setHoldMs] = useState<[number | null, number | null]>([
    null,
    null,
  ]);
  const [reactionMs, setReactionMs] = useState<number | null>(null);
  const [bestReaction, setBestReaction] = useState<
    [number | null, number | null]
  >([null, null]);
  const [progress, setProgress] = useState<GameProgressUpdate | undefined>();

  const resolvedRef = useRef<boolean>(false);
  const roundStartRef = useRef(0);
  /** When the thing to react to appeared (green / target colour / puzzle). */
  const stimulusAtRef = useRef<number | null>(null);
  const holdStartRef = useRef<[number | null, number | null]>([null, null]);
  const heldRef = useRef<[number | null, number | null]>([null, null]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Mirrors of match state for timer callbacks: a timeout runs the closure of
  // the render that scheduled it, so it must never read state directly.
  const challengesRef = useRef<Challenge[]>([]);
  const roundIndexRef = useRef(0);
  const winsRef = useRef<[number, number]>([0, 0]);
  /** The app is not in the foreground: no round may start or be decided. */
  const [away, setAway] = useState(false);
  const awayRef = useRef<boolean>(false);
  const panePointerEvents = usePanePointerEvents();

  const clearTimers = () => {
    for (const tm of timers.current) {
      clearTimeout(tm);
    }
    timers.current = [];
    clearIntervalRef(tickRef);
  };
  const later = (fn: () => void, ms: number) => {
    const tm = setTimeout(fn, ms);
    timers.current.push(tm);
  };

  // Unmount-only cleanup; depending on the per-render `clearTimers` would run
  // it after every render and kill the countdown / round timers.
  useEffect(
    () => () => {
      for (const tm of timers.current) {
        clearTimeout(tm);
      }
      timers.current = [];
      clearIntervalRef(tickRef);
    },
    []
  );

  const challenge = challenges[roundIndex] ?? null;

  const startMatch = (matchPlayers: MatchPlayer[]) => {
    clearTimers();
    setPlayers(matchPlayers);
    const picked = pickChallenges(MAX_ROUNDS);
    challengesRef.current = picked;
    roundIndexRef.current = 0;
    winsRef.current = [0, 0];
    setChallenges(picked);
    setRoundIndex(0);
    setWins([0, 0]);
    setBestReaction([null, null]);
    setProgress(undefined);
    setPhase("playing");
    beginCountdown();
  };

  const beginCountdown = () => {
    resolvedRef.current = false;
    setRoundWinner(null);
    setReactionMs(null);
    setDiscColor(null);
    setGreenOn(false);
    setHoldMs([null, null]);
    holdStartRef.current = [null, null];
    heldRef.current = [null, null];
    stimulusAtRef.current = null;
    if (awayRef.current) {
      setRoundState("idle");
      return;
    }
    setRoundState("countdown");
    setCountdown(3);
    haptic.tap();
    later(() => {
      setCountdown(2);
      haptic.tap();
    }, 700);
    later(() => {
      setCountdown(1);
      haptic.tap();
    }, 1400);
    later(() => {
      setCountdown(0);
      haptic.heavy();
    }, 2100);
    later(goLive, 2500);
  };

  const goLive = () => {
    roundStartRef.current = Date.now();
    setRoundState("live");
    const current = challengesRef.current[roundIndexRef.current];
    if (!current) {
      return;
    }

    if (current.kind === "color") {
      setDiscColor(colorAt(current, 0));
      tickRef.current = setInterval(() => {
        const now = Date.now();
        const color = colorAt(current, now - roundStartRef.current);
        if (color === current.target) {
          stimulusAtRef.current ??= now;
        }
        setDiscColor(color);
      }, 50);
      later(() => resolveRound("tie"), current.totalMs);
    } else if (current.kind === "green") {
      later(() => {
        stimulusAtRef.current = Date.now();
        setGreenOn(true);
        haptic.heavy();
      }, current.delayMs);
      later(() => resolveRound("tie"), current.delayMs + ROUND_TIMEOUT_MS);
    } else if (current.kind === "hold") {
      // Anyone who never releases by the timeout forfeits.
      later(() => finishHold(), current.targetMs + 4000);
    } else {
      stimulusAtRef.current = roundStartRef.current;
      later(() => resolveRound("tie"), ROUND_TIMEOUT_MS);
    }
  };

  const resolveRound = (winner: Seat | "tie", reaction?: number) => {
    if (resolvedRef.current) {
      return;
    }
    resolvedRef.current = true;
    clearTimers();
    setRoundState("resolved");
    setRoundWinner(winner);
    if (winner === "tie") {
      haptic.error();
    } else {
      haptic.success();
      if (reaction !== undefined) {
        setReactionMs(reaction);
        setBestReaction((prev) => {
          const next: [number | null, number | null] = [...prev] as [
            number | null,
            number | null,
          ];
          next[winner] =
            prev[winner] === null
              ? reaction
              : Math.min(prev[winner] as number, reaction);
          return next;
        });
      }
    }

    const nextWins: [number, number] = [...winsRef.current];
    if (winner !== "tie") {
      nextWins[winner] += 1;
    }
    winsRef.current = nextWins;
    setWins(nextWins);
    const roundsPlayed = roundIndexRef.current + 1;

    later(() => {
      if (isMatchOver(nextWins, roundsPlayed)) {
        setProgress(
          recordMatch(
            GAME_ID,
            nextWins.map((score) => ({ score }))
          )
        );
        setPhase("done");
        return;
      }
      roundIndexRef.current = roundsPlayed;
      setRoundIndex(roundsPlayed);
      beginCountdown();
    }, RESULT_PAUSE_MS);
  };

  const finishHold = () => {
    // Also runs from a timeout scheduled in goLive — read the ref, not state.
    const current = challengesRef.current[roundIndexRef.current];
    if (resolvedRef.current || !current || current.kind !== "hold") {
      return;
    }
    const winner = resolveHold(current.targetMs, heldRef.current);
    resolveRound(winner === null ? "tie" : winner);
  };

  const handleTap = (seat: Seat, payload?: number) => {
    if (roundState !== "live" || resolvedRef.current || !challenge) {
      return;
    }
    const reaction =
      Date.now() - (stimulusAtRef.current ?? roundStartRef.current);
    const other: Seat = seat === 0 ? 1 : 0;
    switch (challenge.kind) {
      case "color": {
        const correct = discColor === challenge.target;
        resolveRound(correct ? seat : other, correct ? reaction : undefined);
        return;
      }
      case "odd":
        resolveRound(
          payload === challenge.oddIndex ? seat : other,
          payload === challenge.oddIndex ? reaction : undefined
        );
        return;
      case "math":
        resolveRound(
          payload === challenge.answer ? seat : other,
          payload === challenge.answer ? reaction : undefined
        );
        return;
      case "green":
        resolveRound(greenOn ? seat : other, greenOn ? reaction : undefined);
        return;
      case "hold":
        return;
      default:
        // Exhaustive over Challenge["kind"] — unreachable.
        return;
    }
  };

  const handleHoldStart = (seat: Seat) => {
    if (roundState !== "live" || !challenge || challenge.kind !== "hold") {
      return;
    }
    if (heldRef.current[seat] !== null) {
      return;
    }
    holdStartRef.current[seat] = Date.now();
    setHoldMs((prev) => {
      const next: [number | null, number | null] = [...prev] as [
        number | null,
        number | null,
      ];
      next[seat] = 0;
      return next;
    });
  };

  const handleHoldEnd = (seat: Seat) => {
    const start = holdStartRef.current[seat];
    if (start === null || heldRef.current[seat] !== null) {
      return;
    }
    heldRef.current[seat] = Date.now() - start;
    holdStartRef.current[seat] = null;
    setHoldMs((prev) => {
      const next: [number | null, number | null] = [...prev] as [
        number | null,
        number | null,
      ];
      next[seat] = null;
      return next;
    });
    haptic.tap();
    if (heldRef.current[0] !== null && heldRef.current[1] !== null) {
      finishHold();
    }
  };

  /** The system took the touch away: not a release, the player may hold again. */
  const handleHoldCancel = (seat: Seat) => {
    if (holdStartRef.current[seat] === null) {
      return;
    }
    holdStartRef.current[seat] = null;
    setHoldMs((prev) => (seat === 0 ? [null, prev[1]] : [prev[0], null]));
  };

  const handleTouchAction = ({ target, type }: TouchAction) => {
    switch (type) {
      case "tap":
        handleTap(target.seat, target.payload);
        return;
      case "holdStart":
        handleHoldStart(target.seat);
        return;
      case "holdEnd":
        handleHoldEnd(target.seat);
        return;
      case "holdCancel":
        handleHoldCancel(target.seat);
        return;
      default:
        // Exhaustive over TouchAction["type"] — unreachable.
        return;
    }
  };

  // Leaving the app abandons the running mini-round (the score stays); it
  // starts over with a fresh countdown once the players are back. A round that
  // is already decided keeps its result.
  useAutoPause(() => {
    awayRef.current = true;
    setAway(true);
    if (roundState === "countdown" || roundState === "live") {
      clearTimers();
      setRoundState("idle");
    }
  }, phase === "playing");

  const comeBack = useEffectEvent(() => {
    awayRef.current = false;
    setAway(false);
    if (phase === "playing" && roundState === "idle") {
      beginCountdown();
    }
  });
  useEffect(() => {
    if (!away) {
      return;
    }
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        comeBack();
      }
    });
    return () => sub.remove();
  }, [away]);

  if (phase === "setup") {
    return (
      <PlayerSetup
        fixedCount={2}
        onStart={startMatch}
        subtitle={t("sdLayFlat")}
        title={t("gameSplitDuelName")}
      />
    );
  }

  const statusFor = (seat: Seat): PaneStatus => {
    if (roundState === "idle") {
      return "idle";
    }
    if (roundState === "countdown") {
      return "countdown";
    }
    if (roundState === "live") {
      return "live";
    }
    if (roundWinner === "tie" || roundWinner === null) {
      return "tie";
    }
    return roundWinner === seat ? "won" : "lost";
  };

  const paneProps = (seat: Seat) => ({
    challenge,
    countdown,
    discColor,
    greenOn,
    holdMs: holdMs[seat],
    onHoldToggle: () =>
      holdMs[seat] === null ? handleHoldStart(seat) : handleHoldEnd(seat),
    onTap: (payload?: number) => handleTap(seat, payload),
    player: players[seat],
    reactionMs: roundWinner === seat ? reactionMs : null,
    status: statusFor(seat),
    wins: wins[seat],
  });

  return (
    <A11yOverlayScope>
      <View style={styles.screen}>
        <A11yOverlayContent style={styles.root}>
          <DuelTouchArea onAction={handleTouchAction} style={styles.touchArea}>
            {/* Top player faces the other way — rotate their whole pane. */}
            <RNView
              pointerEvents={panePointerEvents}
              style={[styles.half, styles.rotated]}
            >
              <DuelPane {...paneProps(1)} />
            </RNView>

            <RNView
              style={[
                styles.divider,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text
                style={[
                  styles.roundText,
                  { color: theme.mutedText, transform: [{ rotate: "180deg" }] },
                ]}
              >
                {t("mpRoundOf", {
                  round: Math.min(roundIndex + 1, MAX_ROUNDS),
                  total: MAX_ROUNDS,
                })}
              </Text>
              <GameControls onReset={() => startMatch(players)} />
              <Text style={[styles.roundText, { color: theme.mutedText }]}>
                {t("mpRoundOf", {
                  round: Math.min(roundIndex + 1, MAX_ROUNDS),
                  total: MAX_ROUNDS,
                })}
              </Text>
            </RNView>

            <RNView pointerEvents={panePointerEvents} style={styles.half}>
              <DuelPane {...paneProps(0)} />
            </RNView>
          </DuelTouchArea>
        </A11yOverlayContent>
        {phase === "done" ? (
          <MatchResult
            onChangePlayers={() => setPhase("setup")}
            onRematch={() => startMatch(players)}
            progress={progress}
            scoreLabel={(n) => tn("mpWinsLabel", n)}
            standings={players.map((p, i) => ({
              detail:
                bestReaction[i] === null
                  ? undefined
                  : t("sdFastest", {
                      ms: Math.round(bestReaction[i] as number),
                    }),
              player: p,
              score: wins[i],
            }))}
            winnerIndex={getSoleWinnerIndex(wins.map((score) => ({ score })))}
          />
        ) : null}
      </View>
    </A11yOverlayScope>
  );
}

const styles = StyleSheet.create({
  divider: {
    alignItems: "center",
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  half: { flex: 1 },
  root: { flex: 1, padding: Spacing.sm },
  rotated: { transform: [{ rotate: "180deg" }] },
  roundText: { ...TextStyle.chipLabel },
  screen: { flex: 1 },
  touchArea: { flex: 1, gap: Spacing.sm },
});
