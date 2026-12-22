import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Pressable, View as RNView, StyleSheet } from "react-native";
import ReAnimated from "react-native-reanimated";

import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameControls from "@/components/GameControls";
import GamePauseOverlay from "@/components/GamePauseOverlay";
import GameResult from "@/components/GameResult";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Shadow, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useAnimatedPress } from "@/hooks/useAnimatedPress";
import { useAutoPause } from "@/hooks/useAutoPause";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";

import { SCRAMBLE_WORDS } from "./words";

/** Cap system font scaling inside fixed-size board cells so text never overflows them. */
const CELL_FONT_SCALE = 1.3;

// ─── Constants ────────────────────────────────────────────────────────────────

const ROUND_COUNT = 12;
const ROUND_SECONDS = 30;
const MAX_SKIPS = 3;
const CORRECT_FLASH_MS = 600;
const TIMER_TICK_MS = 100;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Fisher-Yates shuffle, returns a new array. */
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Scramble a word's letters; re-tries until the result differs from the original. */
function scrambleWord(word: string): string[] {
  const letters = word.split("");
  let scrambled = shuffle(letters);
  let attempts = 0;
  while (scrambled.join("") === word && attempts < 20) {
    scrambled = shuffle(letters);
    attempts += 1;
  }
  return scrambled;
}

/** Pick 12 words randomly from the pool, return them shuffled. */
function pickWords(language: string): string[] {
  return shuffle(SCRAMBLE_WORDS[language] ?? SCRAMBLE_WORDS.en).slice(
    0,
    ROUND_COUNT
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

type Phase =
  | "idle"
  | "playing"
  | "paused"
  | "correct-flash"
  | "time-up-flash"
  | "over";

interface LetterTile {
  /** Position index in the scrambled array (stable key). */
  id: number;
  letter: string;
  used: boolean;
}

// ─── Letter tile with press bounce ────────────────────────────────────────────

const AnimatedPressable = ReAnimated.createAnimatedComponent(Pressable);

interface ScrambleTileProps {
  disabled: boolean;
  onPress: () => void;
  theme: (typeof Colors)["light"];
  tile: LetterTile;
}

function ScrambleTile({ tile, disabled, onPress, theme }: ScrambleTileProps) {
  const { onPressIn, onPressOut, animatedStyle } = useAnimatedPress(0.88);

  return (
    <AnimatedPressable
      accessibilityLabel={tile.letter}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        styles.tile,
        {
          backgroundColor: tile.used ? theme.surface : theme.tint,
          borderColor: tile.used ? theme.border : theme.tint,
          opacity: tile.used ? 0.3 : 1,
        },
        animatedStyle,
      ]}
    >
      <Text
        maxFontSizeMultiplier={CELL_FONT_SCALE}
        style={[
          styles.tileLetter,
          { color: tile.used ? theme.mutedText : theme.onTint },
        ]}
      >
        {tile.letter}
      </Text>
    </AnimatedPressable>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function WordScrambleGame() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t, language } = useTranslation();
  const haptic = useHaptic();
  const updateProgress = useGameStore((s) => s.updateProgress);
  const storedBest = useGameStore(
    (s) => s.progress["word-scramble"]?.highScore ?? 0
  );

  // ── Game state ──
  const [phase, setPhase] = useState<Phase>("idle");
  const [words, setWords] = useState<string[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [tiles, setTiles] = useState<LetterTile[]>([]);
  const [answer, setAnswer] = useState<
    Array<{ tileId: number; letter: string }>
  >([]);
  const [score, setScore] = useState(0);
  const [skipsRemaining, setSkipsRemaining] = useState(MAX_SKIPS);
  const [timeRemaining, setTimeRemaining] = useState(ROUND_SECONDS);
  const [progressInfo, setProgressInfo] = useState<GameProgressUpdate | null>(
    null
  );

  // ── Refs ──
  const timerDeadline = useRef<number>(0);
  const pausedTimeRemaining = useRef<number>(ROUND_SECONDS);
  const timerInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  // Pending correct/time-up flash → next-round advance. Cleared on restart and
  // unmount so a stale flash can't advance (or score) a newer game.
  const flashTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Animations ──
  // New-word tiles pop-in (single container animation)
  const tilesAnim = useRef(new Animated.Value(1)).current;
  // Solved-word pulse on the answer row
  const solvedAnim = useRef(new Animated.Value(1)).current;

  // ─── Timer ───────────────────────────────────────────────────────────────────

  const stopTimer = useCallback(() => {
    if (timerInterval.current !== null) {
      clearInterval(timerInterval.current);
      timerInterval.current = null;
    }
  }, []);

  const startTimer = useCallback(
    (seconds: number) => {
      stopTimer();
      timerDeadline.current = Date.now() + seconds * 1000;
      // Show the full time at once. Without this the previous round's 0 is
      // still in state when the phase turns "playing", so one time-out
      // would instantly time out every following round.
      setTimeRemaining(seconds);
      timerInterval.current = setInterval(() => {
        const remaining = Math.max(
          0,
          (timerDeadline.current - Date.now()) / 1000
        );
        setTimeRemaining(remaining);
      }, TIMER_TICK_MS);
    },
    [stopTimer]
  );

  const clearFlash = useCallback(() => {
    if (flashTimeout.current !== null) {
      clearTimeout(flashTimeout.current);
      flashTimeout.current = null;
    }
  }, []);

  const scheduleFlash = useCallback(
    (fn: () => void, ms: number) => {
      clearFlash();
      flashTimeout.current = setTimeout(() => {
        flashTimeout.current = null;
        fn();
      }, ms);
    },
    [clearFlash]
  );

  // ─── Round setup ─────────────────────────────────────────────────────────────

  const setupRound = useCallback(
    (wordList: string[], index: number) => {
      const word = wordList[index];
      const scrambled = scrambleWord(word);
      const newTiles: LetterTile[] = scrambled.map((letter, i) => ({
        id: i,
        letter,
        used: false,
      }));
      setTiles(newTiles);
      setAnswer([]);
      setPhase("playing");
      startTimer(ROUND_SECONDS);
    },
    [startTimer]
  );

  // ─── Time-up handler ─────────────────────────────────────────────────────────

  const handleTimeUp = useCallback(
    (
      currentRoundIndex: number,
      currentWords: string[],
      currentScore: number,
      _currentSkips: number
    ) => {
      stopTimer();
      haptic.heavy();
      setPhase("time-up-flash");

      scheduleFlash(() => {
        const nextIndex = currentRoundIndex + 1;
        if (nextIndex >= ROUND_COUNT) {
          const info = updateProgress("word-scramble", currentScore);
          setProgressInfo(info);
          setPhase("over");
        } else {
          setRoundIndex(nextIndex);
          setupRound(currentWords, nextIndex);
        }
      }, 800);
    },
    [haptic, scheduleFlash, setupRound, stopTimer, updateProgress]
  );

  // ─── Timer effect: watch for time reaching 0 ──────────────────────────────────

  useEffect(() => {
    if (phase !== "playing") {
      return;
    }
    if (timeRemaining <= 0) {
      // Snapshot current state values via refs to avoid stale closures
      handleTimeUp(roundIndex, words, score, skipsRemaining);
    }
  }, [
    timeRemaining,
    phase,
    handleTimeUp,
    roundIndex,
    words,
    score,
    skipsRemaining,
  ]);

  // Cleanup on unmount
  useEffect(
    () => () => {
      stopTimer();
      clearFlash();
    },
    [stopTimer, clearFlash]
  );

  // New-word tiles pop-in whenever the round (or word list) changes
  useEffect(() => {
    if (words.length === 0) {
      return;
    }
    tilesAnim.setValue(0);
    Animated.spring(tilesAnim, {
      bounciness: 8,
      speed: 22,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [words, tilesAnim]);

  // Solved-word pulse on the answer row
  useEffect(() => {
    if (phase !== "correct-flash") {
      return;
    }
    solvedAnim.setValue(1);
    Animated.sequence([
      Animated.timing(solvedAnim, {
        duration: 110,
        toValue: 1.08,
        useNativeDriver: true,
      }),
      Animated.timing(solvedAnim, {
        duration: 140,
        toValue: 1,
        useNativeDriver: true,
      }),
    ]).start();
  }, [phase, solvedAnim]);

  // ─── Start game ──────────────────────────────────────────────────────────────

  const startGame = useCallback(() => {
    const newWords = pickWords(language);
    setWords(newWords);
    setRoundIndex(0);
    setScore(0);
    setSkipsRemaining(MAX_SKIPS);
    setProgressInfo(null);
    setupRound(newWords, 0);
  }, [language, setupRound]);

  // ─── Tap a scrambled tile ────────────────────────────────────────────────────

  const handleTileTap = useCallback(
    (tileId: number) => {
      if (phase !== "playing") {
        return;
      }

      const tappedTile = tiles.find((tile) => tile.id === tileId);
      if (!tappedTile || tappedTile.used) {
        return;
      }

      haptic.tap();

      const newAnswer = [...answer, { letter: tappedTile.letter, tileId }];
      const newTiles = tiles.map((tile) =>
        tile.id === tileId ? { ...tile, used: true } : tile
      );

      const currentWord = words[roundIndex];

      if (newAnswer.length === currentWord.length) {
        // All letters placed — check correctness
        const formed = newAnswer.map((a) => a.letter).join("");
        if (formed === currentWord) {
          // Correct!
          stopTimer();
          haptic.success();
          const bonus = Math.min(5, Math.floor(timeRemaining / 6));
          const gained = 10 + bonus;
          const nextScore = score + gained;

          setAnswer(newAnswer);
          setTiles(newTiles);
          setScore(nextScore);
          setPhase("correct-flash");

          scheduleFlash(() => {
            const nextIndex = roundIndex + 1;
            if (nextIndex >= ROUND_COUNT) {
              const info = updateProgress("word-scramble", nextScore);
              setProgressInfo(info);
              setPhase("over");
            } else {
              setRoundIndex(nextIndex);
              setupRound(words, nextIndex);
            }
          }, CORRECT_FLASH_MS);
        } else {
          // Wrong permutation (shouldn't normally happen with correct word-tap logic,
          // but handle gracefully: reset answer and re-enable tiles)
          haptic.error();
          setAnswer([]);
          setTiles(tiles.map((tile) => ({ ...tile, used: false })));
        }
      } else {
        setAnswer(newAnswer);
        setTiles(newTiles);
      }
    },
    [
      phase,
      tiles,
      answer,
      words,
      roundIndex,
      score,
      timeRemaining,
      haptic,
      stopTimer,
      scheduleFlash,
      setupRound,
      updateProgress,
    ]
  );

  // ─── Backspace ───────────────────────────────────────────────────────────────

  const handleBackspace = useCallback(() => {
    if (phase !== "playing" || answer.length === 0) {
      return;
    }

    haptic.tap();
    const last = answer.at(-1);
    if (!last) {
      return;
    }
    const newAnswer = answer.slice(0, -1);
    const newTiles = tiles.map((tile) =>
      tile.id === last.tileId ? { ...tile, used: false } : tile
    );
    setAnswer(newAnswer);
    setTiles(newTiles);
  }, [phase, answer, tiles, haptic]);

  // ─── Skip ────────────────────────────────────────────────────────────────────

  const handleSkip = useCallback(() => {
    if (phase !== "playing" || skipsRemaining <= 0) {
      return;
    }

    haptic.tap();
    stopTimer();
    const nextSkips = skipsRemaining - 1;
    setSkipsRemaining(nextSkips);

    const nextIndex = roundIndex + 1;
    if (nextIndex >= ROUND_COUNT) {
      const info = updateProgress("word-scramble", score);
      setProgressInfo(info);
      setPhase("over");
    } else {
      setRoundIndex(nextIndex);
      setupRound(words, nextIndex);
    }
  }, [
    phase,
    skipsRemaining,
    roundIndex,
    words,
    score,
    haptic,
    stopTimer,
    setupRound,
    updateProgress,
  ]);

  // ─── Pause / Resume ──────────────────────────────────────────────────────────

  const handlePause = useCallback(() => {
    if (phase !== "playing") {
      return;
    }
    stopTimer();
    pausedTimeRemaining.current = Math.max(
      0,
      (timerDeadline.current - Date.now()) / 1000
    );
    setPhase("paused");
  }, [phase, stopTimer]);

  // Leaving the app (home, call, lock) pauses the round; resuming is manual.
  useAutoPause(handlePause, phase === "playing");

  const handleResume = useCallback(() => {
    if (phase !== "paused") {
      return;
    }
    startTimer(pausedTimeRemaining.current);
    setPhase("playing");
  }, [phase, startTimer]);

  // ─── Restart ─────────────────────────────────────────────────────────────────

  const handleRestart = useCallback(() => {
    stopTimer();
    clearFlash();
    startGame();
  }, [stopTimer, clearFlash, startGame]);

  // ─── Derived values ──────────────────────────────────────────────────────────

  const currentWord = words[roundIndex] ?? "";
  const timerProgress = timeRemaining / ROUND_SECONDS; // 1.0 → 0.0
  let timerColor = theme.danger;
  if (timeRemaining > 15) {
    timerColor = theme.tint;
  } else if (timeRemaining > 8) {
    timerColor = theme.warning;
  }

  const isCorrectFlash = phase === "correct-flash";
  const isTimeUpFlash = phase === "time-up-flash";

  // ─── Idle screen ─────────────────────────────────────────────────────────────

  if (phase === "idle") {
    return (
      <View style={styles.root}>
        <View style={styles.idleContainer}>
          <Text style={[styles.idleTitle, { color: theme.text }]}>
            {t("gameWordScrambleName")}
          </Text>
          <Text style={[styles.idleSubtitle, { color: theme.mutedText }]}>
            {t("wsTapLetters")}
          </Text>
          <Pressable
            accessibilityLabel={t("gameTapToStart")}
            accessibilityRole="button"
            onPress={startGame}
            style={[styles.startButton, { backgroundColor: theme.tint }]}
          >
            <Text style={[styles.startButtonText, { color: theme.onTint }]}>
              {t("gameTapToStart")}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ─── Over screen ─────────────────────────────────────────────────────────────

  if (phase === "over") {
    return (
      <View style={styles.root}>
        <GameResult
          best={progressInfo?.best ?? storedBest}
          isNewBest={progressInfo?.isNewBest ?? false}
          last={progressInfo?.previousLast}
          onPlayAgain={handleRestart}
          score={score}
          streak={progressInfo?.currentStreak}
          title={t("wsWellDone")}
        />
      </View>
    );
  }

  // ─── Playing / Paused / Flash screens ────────────────────────────────────────

  return (
    <A11yOverlayScope>
      <View style={styles.screen}>
        <A11yOverlayContent style={styles.root}>
          {/* Header row */}
          <RNView style={styles.headerRow}>
            <RNView style={styles.headerStats}>
              {/* Round indicator */}
              <RNView
                style={[styles.statPill, { backgroundColor: theme.card }]}
              >
                <Text style={[styles.statLabel, { color: theme.mutedText }]}>
                  {t("wsRound")}
                </Text>
                <Text style={[styles.statValue, { color: theme.text }]}>
                  {roundIndex + 1}
                  <Text style={[styles.statTotal, { color: theme.mutedText }]}>
                    /{ROUND_COUNT}
                  </Text>
                </Text>
              </RNView>
              {/* Score */}
              <RNView
                style={[styles.statPill, { backgroundColor: theme.card }]}
              >
                <Text style={[styles.statLabel, { color: theme.mutedText }]}>
                  {t("wsScore").toUpperCase()}
                </Text>
                <Text style={[styles.statValue, { color: theme.tint }]}>
                  {score}
                </Text>
              </RNView>
            </RNView>

            <GameControls
              isPaused={phase === "paused"}
              onPause={phase === "playing" ? handlePause : undefined}
              onReset={handleRestart}
            />
          </RNView>

          {/* Timer bar */}
          <RNView
            style={[
              styles.timerTrack,
              { backgroundColor: theme.progressTrack },
            ]}
          >
            <RNView
              style={[
                styles.timerFill,
                {
                  backgroundColor: timerColor,
                  width: `${Math.round(timerProgress * 100)}%` as `${number}%`,
                },
              ]}
            />
          </RNView>

          {/* Timer seconds */}
          <Text style={[styles.timerText, { color: timerColor }]}>
            {Math.ceil(timeRemaining)}s
          </Text>

          {/* Flash feedback */}
          {isCorrectFlash || isTimeUpFlash ? (
            <RNView
              style={[
                styles.flashBanner,
                {
                  backgroundColor: isCorrectFlash
                    ? theme.successSurface
                    : theme.dangerSurface,
                  borderColor: isCorrectFlash
                    ? theme.successBorder
                    : theme.dangerBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.flashText,
                  {
                    color: isCorrectFlash ? theme.successBorder : theme.danger,
                  },
                ]}
              >
                {isCorrectFlash ? t("wsCorrect") : t("wsTimeUp")}
              </Text>
            </RNView>
          ) : null}

          {/* Hint text */}
          {phase === "playing" && (
            <Text style={[styles.hintText, { color: theme.mutedText }]}>
              {t("wsTapLetters")}
            </Text>
          )}

          {/* Scrambled letter tiles */}
          <Animated.View
            style={[
              styles.tilesContainer,
              {
                opacity: tilesAnim,
                transform: [
                  {
                    scale: tilesAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.92, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            {tiles.map((tile) => (
              <ScrambleTile
                disabled={tile.used || phase !== "playing"}
                key={tile.id}
                onPress={() => handleTileTap(tile.id)}
                theme={theme}
                tile={tile}
              />
            ))}
          </Animated.View>

          {/* Answer boxes */}
          <Animated.View
            style={[
              styles.answerContainer,
              { transform: [{ scale: solvedAnim }] },
            ]}
          >
            {currentWord.split("").map((_, i) => {
              const filled = answer[i];
              let boxBg = theme.surface;
              let boxBorder = theme.border;
              let letterColor = theme.border;
              if (filled) {
                boxBg = isCorrectFlash ? theme.successSurface : theme.elevated;
                boxBorder = isCorrectFlash ? theme.successBorder : theme.tint;
                letterColor = isCorrectFlash ? theme.successBorder : theme.text;
              }
              return (
                <RNView
                  key={i}
                  style={[
                    styles.answerBox,
                    {
                      backgroundColor: boxBg,
                      borderColor: boxBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.answerLetter,
                      {
                        color: letterColor,
                      },
                    ]}
                  >
                    {filled ? filled.letter : "_"}
                  </Text>
                </RNView>
              );
            })}
          </Animated.View>

          {/* Action buttons: Backspace + Skip */}
          <RNView style={styles.actionsRow}>
            <Pressable
              accessibilityLabel={t("a11yBackspace")}
              accessibilityRole="button"
              disabled={phase !== "playing" || answer.length === 0}
              onPress={handleBackspace}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                  opacity: phase !== "playing" || answer.length === 0 ? 0.4 : 1,
                },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: theme.text }]}>
                ⌫
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel={t("wsSkip")}
              accessibilityRole="button"
              disabled={phase !== "playing" || skipsRemaining <= 0}
              onPress={handleSkip}
              style={[
                styles.actionBtn,
                styles.skipBtn,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                  opacity: phase !== "playing" || skipsRemaining <= 0 ? 0.4 : 1,
                },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: theme.mutedText }]}>
                {t("wsSkip")}
              </Text>
              <Text style={[styles.skipCount, { color: theme.tint }]}>
                {skipsRemaining}
              </Text>
            </Pressable>
          </RNView>

          {/* Skips remaining label */}
          <Text style={[styles.skipsLabel, { color: theme.mutedText }]}>
            {t("wsSkipsLeft", { n: skipsRemaining })}
          </Text>
        </A11yOverlayContent>
        {/* Pause overlay */}
        <GamePauseOverlay
          onRestart={handleRestart}
          onResume={handleResume}
          visible={phase === "paused"}
        />
      </View>
    </A11yOverlayScope>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  actionBtn: {
    alignItems: "center",
    borderRadius: Radius.button,
    borderWidth: 1,
    flexDirection: "row",
    gap: Spacing.xs,
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm + 2,
  },
  actionBtnText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },

  // ── Action buttons ──
  actionsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    justifyContent: "center",
    marginTop: Spacing.xs,
  },
  answerBox: {
    alignItems: "center",
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    height: 42,
    justifyContent: "center",
    width: 36,
  },

  // ── Answer boxes ──
  answerContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    justifyContent: "center",
    paddingVertical: Spacing.sm,
  },
  answerLetter: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.black,
  },

  // ── Flash ──
  flashBanner: {
    alignItems: "center",
    borderRadius: Radius.card,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  flashText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.black,
    letterSpacing: 1,
  },

  // ── Header ──
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  headerStats: {
    flexDirection: "row",
    gap: Spacing.sm,
  },

  // ── Hint ──
  hintText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    letterSpacing: 0.5,
    textAlign: "center",
    textTransform: "uppercase",
  },

  // ── Idle ──
  idleContainer: {
    alignItems: "center",
    flex: 1,
    gap: Spacing.xl,
    justifyContent: "center",
  },
  idleSubtitle: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    textAlign: "center",
  },
  idleTitle: {
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.black,
    letterSpacing: -0.5,
    textAlign: "center",
  },
  root: {
    flex: 1,
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  screen: { flex: 1 },
  skipBtn: {
    paddingHorizontal: Spacing["2xl"],
  },
  skipCount: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.black,
  },
  skipsLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    letterSpacing: 0.5,
    textAlign: "center",
    textTransform: "uppercase",
  },
  startButton: {
    borderRadius: Radius.button,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing["4xl"],
    paddingVertical: Spacing.lg,
    ...Shadow.card,
  },
  startButtonText: {
    ...TextStyle.buttonPrimary,
  },
  statLabel: {
    ...TextStyle.statLabel,
  },
  statPill: {
    alignItems: "baseline",
    borderRadius: Radius.pill,
    flexDirection: "row",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  statTotal: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  statValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.black,
  },
  tile: {
    alignItems: "center",
    borderRadius: Radius.md,
    borderWidth: 1.5,
    height: 44,
    justifyContent: "center",
    width: 44,
    ...Shadow.card,
  },
  tileLetter: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.black,
  },

  // ── Scrambled tiles ──
  tilesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    justifyContent: "center",
    paddingVertical: Spacing.sm,
  },
  timerFill: {
    borderRadius: Radius.pill,
    height: "100%",
  },
  timerText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    marginTop: -Spacing.xs,
    textAlign: "right",
  },

  // ── Timer ──
  timerTrack: {
    borderRadius: Radius.pill,
    height: 6,
    overflow: "hidden",
  },
});
