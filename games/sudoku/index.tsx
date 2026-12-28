import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Pressable,
  View as RNView,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from "react-native";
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
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useAutoPause } from "@/hooks/useAutoPause";
import {
  savedSeconds,
  useDailyNumber,
  useDailyRandom,
  useDailySave,
} from "@/hooks/useDaily";
import { useGameDimensions } from "@/hooks/useGameDimensions";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";
import {
  applyMove,
  computeErrors,
  formatTime,
  getCol,
  getRow,
  isPeer,
  isSolved,
  transformPuzzle,
} from "./logic";
import { PUZZLES } from "./puzzles";

/** Cap system font scaling inside fixed-size board cells so text never overflows them. */
const CELL_FONT_SCALE = 1.3;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Difficulty = "easy" | "medium" | "hard";

/** Rough solve time shown on the difficulty picker. */
const DIFFICULTY_MINUTES: Record<Difficulty, number> = {
  easy: 10,
  hard: 30,
  medium: 20,
};
type Phase = "idle" | "selecting" | "playing" | "paused" | "over";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Pure helpers live in ./logic (unit-tested).

// ---------------------------------------------------------------------------
// Animated pressables
// ---------------------------------------------------------------------------

interface SavedSudoku {
  board: number[];
  clues: number[];
  difficulty: Difficulty;
  hintsUsed: number;
  seconds: number;
  solution: number[];
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable with a subtle press-in bounce (numpad keys). */
function BouncyPressable({
  style,
  disabled,
  onPress,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const springTo = (toValue: number) =>
    Animated.spring(scale, {
      damping: 14,
      stiffness: 320,
      toValue,
      useNativeDriver: true,
    }).start();

  return (
    <AnimatedPressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => springTo(0.88)}
      onPressOut={() => springTo(1)}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function SudokuGame() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t } = useTranslation();
  const haptic = useHaptic();
  const { width: screenWidth } = useGameDimensions();

  const updateProgress = useGameStore((s) => s.updateProgress);

  // ── Phase & game state ──────────────────────────────────────────────────
  const [phase, setPhase] = useState<Phase>("idle");
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty | null>(null);
  const [board, setBoard] = useState<number[]>(new Array(81).fill(0));
  const [clues, setClues] = useState<number[]>(new Array(81).fill(0));
  const [solution, setSolution] = useState<number[]>(new Array(81).fill(0));
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [errors, setErrors] = useState<Set<number>>(new Set());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [result, setResult] = useState<GameProgressUpdate | null>(null);

  // Wall-clock timer refs
  const startTimeRef = useRef<number>(0);
  const pausedAccumulatedRef = useRef<number>(0);
  /** Clock running? Keeps a double pause (auto-pause + button) from adding twice. */
  const clockRunningRef = useRef<boolean>(false);
  // Synchronous solved guard so the two win paths (number input, hint) can
  // never both record the game.
  const solvedRef = useRef(false);

  // ── Animations ──────────────────────────────────────────────────────────
  const selectPulse = useRef(new Animated.Value(1)).current;
  const gridShake = useRef(new Animated.Value(0)).current;

  // Subtle pop when a cell becomes selected
  useEffect(() => {
    if (selectedCell === null) {
      return;
    }
    selectPulse.setValue(0.85);
    Animated.spring(selectPulse, {
      damping: 13,
      stiffness: 300,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [selectedCell, selectPulse]);

  // Horizontal shake on invalid entry
  const triggerShake = useCallback(() => {
    gridShake.setValue(0);
    Animated.sequence([
      Animated.timing(gridShake, {
        duration: 40,
        toValue: 6,
        useNativeDriver: true,
      }),
      Animated.timing(gridShake, {
        duration: 60,
        toValue: -6,
        useNativeDriver: true,
      }),
      Animated.timing(gridShake, {
        duration: 60,
        toValue: 4,
        useNativeDriver: true,
      }),
      Animated.timing(gridShake, {
        duration: 40,
        toValue: 0,
        useNativeDriver: true,
      }),
    ]).start();
  }, [gridShake]);

  // ── Timer ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== "playing") {
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds(
        Math.floor(
          pausedAccumulatedRef.current +
            (Date.now() - startTimeRef.current) / 1000
        )
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  // ── Grid sizing ─────────────────────────────────────────────────────────
  const gridPadding = Spacing.lg * 2;
  const cellSize = Math.floor((screenWidth - gridPadding) / 9);

  const day = useDailyNumber();
  const newRandom = useDailyRandom("sudoku");

  // ── Start puzzle ─────────────────────────────────────────────────────────
  const startDifficulty = useCallback(
    (difficulty: Difficulty) => {
      const random = newRandom();
      const pool = PUZZLES.filter((p) => p.difficulty === difficulty);
      const puzzle = transformPuzzle(
        pool[Math.floor(random() * pool.length)],
        random
      );

      setClues([...puzzle.clues]);
      setSolution([...puzzle.solution]);
      setBoard([...puzzle.clues]);
      setSelectedCell(null);
      setErrors(new Set());
      setHintsLeft(3);
      setHintsUsed(0);
      pausedAccumulatedRef.current = 0;
      startTimeRef.current = Date.now();
      clockRunningRef.current = true;
      setElapsedSeconds(0);
      setSelectedDifficulty(difficulty);
      solvedRef.current = false;
      setPhase("playing");
      haptic.tap();
    },
    [haptic, newRandom]
  );

  // ── Reset to idle ────────────────────────────────────────────────────────
  const resetToIdle = useCallback(() => {
    setPhase("idle");
    setSelectedDifficulty(null);
    setResult(null);
    setSelectedCell(null);
  }, []);

  // ── Pause / resume ───────────────────────────────────────────────────────
  const handlePause = useCallback(() => {
    // Idempotent: a second pause before re-render must not count the same
    // stretch twice.
    if (!clockRunningRef.current) {
      return;
    }
    clockRunningRef.current = false;
    // Exact seconds (floored only when read) so pauses never drop time.
    pausedAccumulatedRef.current += (Date.now() - startTimeRef.current) / 1000;
    setPhase("paused");
  }, []);

  // Leaving the app (home, call, lock) pauses the clock; resuming is manual.
  useAutoPause(handlePause, phase === "playing");

  const handleResume = useCallback(() => {
    clockRunningRef.current = true;
    startTimeRef.current = Date.now();
    setPhase("playing");
  }, []);

  // A started daily puzzle comes back paused, with its clock standing.
  useDailySave<SavedSudoku>(
    (phase === "playing" || phase === "paused") && selectedDifficulty
      ? {
          board,
          clues,
          difficulty: selectedDifficulty,
          hintsUsed,
          seconds: savedSeconds(elapsedSeconds),
          solution,
        }
      : null,
    (saved) => {
      setClues(saved.clues);
      setSolution(saved.solution);
      setBoard(saved.board);
      setErrors(computeErrors(saved.board, saved.solution));
      setHintsLeft(3 - saved.hintsUsed);
      setHintsUsed(saved.hintsUsed);
      setSelectedDifficulty(saved.difficulty);
      setElapsedSeconds(saved.seconds);
      pausedAccumulatedRef.current = saved.seconds;
      setPhase("paused");
    }
  );

  // ── Cell tap ─────────────────────────────────────────────────────────────
  const handleCellPress = useCallback(
    (idx: number) => {
      if (phase !== "playing") {
        return;
      }
      if (clues[idx] !== 0) {
        return;
      }
      haptic.tap();
      setSelectedCell((prev) => (prev === idx ? null : idx));
    },
    [phase, clues, haptic]
  );

  // ── Number input ─────────────────────────────────────────────────────────
  const handleNumberInput = useCallback(
    (num: number) => {
      if (phase !== "playing" || selectedCell === null) {
        return;
      }
      if (clues[selectedCell] !== 0) {
        return;
      }

      haptic.tap();

      // Computed from current state outside any updater: React 19 may run a
      // setBoard updater lazily, so values assigned inside it are not
      // readable right after the call.
      const move = applyMove(board, solution, selectedCell, num, clues);
      setBoard(move.board);
      setErrors(move.errors);
      if (move.isError) {
        triggerShake();
      }

      if (move.won && !solvedRef.current) {
        solvedRef.current = true;
        haptic.success();
        const finalScore = Math.max(
          500,
          5000 - elapsedSeconds * 8 - hintsUsed * 200
        );
        const extraOpts =
          selectedDifficulty === "hard" && hintsUsed === 0
            ? { levelStarsPatch: { "hard-no-hint": 1 as const }, won: true }
            : { won: true };
        const update = updateProgress("sudoku", finalScore, extraOpts);
        setResult(update);
        setPhase("over");
      }
    },
    [
      phase,
      selectedCell,
      clues,
      board,
      solution,
      elapsedSeconds,
      hintsUsed,
      selectedDifficulty,
      haptic,
      updateProgress,
      triggerShake,
    ]
  );

  // ── Erase ────────────────────────────────────────────────────────────────
  const handleErase = useCallback(() => {
    if (phase !== "playing" || selectedCell === null) {
      return;
    }
    if (clues[selectedCell] !== 0) {
      return;
    }
    haptic.tap();
    const move = applyMove(board, solution, selectedCell, 0, clues);
    setBoard(move.board);
    setErrors(move.errors);
  }, [phase, selectedCell, clues, board, solution, haptic]);

  // ── Hint ─────────────────────────────────────────────────────────────────
  const handleHint = useCallback(() => {
    if (phase !== "playing" || hintsLeft <= 0) {
      return;
    }

    const emptyIndices = board
      .map((v, i) => (v === 0 && clues[i] === 0 ? i : -1))
      .filter((i) => i !== -1);

    if (emptyIndices.length === 0) {
      return;
    }

    const target =
      selectedCell !== null &&
      board[selectedCell] === 0 &&
      clues[selectedCell] === 0
        ? selectedCell
        : emptyIndices[0];

    haptic.success();
    setHintsLeft((h) => h - 1);
    setHintsUsed((h) => h + 1);
    setSelectedCell(target);

    const next = [...board];
    next[target] = solution[target];
    setBoard(next);
    setErrors(computeErrors(next, solution));

    const won = isSolved(next, solution, clues);
    if (won && !solvedRef.current) {
      solvedRef.current = true;
      const usedAfter = hintsUsed + 1;
      const finalScore = Math.max(
        500,
        5000 - elapsedSeconds * 8 - usedAfter * 200
      );
      const update = updateProgress("sudoku", finalScore, { won: true });
      setResult(update);
      setPhase("over");
    }
  }, [
    phase,
    hintsLeft,
    board,
    clues,
    solution,
    selectedCell,
    elapsedSeconds,
    hintsUsed,
    haptic,
    updateProgress,
  ]);

  // ── Border widths for 3×3 box lines ─────────────────────────────────────
  const getCellBorderRight = (idx: number): number => {
    const col = getCol(idx);
    if (col === 8) {
      return 0;
    }
    if (col === 2 || col === 5) {
      return 2;
    }
    return 0.5;
  };

  const getCellBorderBottom = (idx: number): number => {
    const row = getRow(idx);
    if (row === 8) {
      return 0;
    }
    if (row === 2 || row === 5) {
      return 2;
    }
    return 0.5;
  };

  // ── Difficulty helpers ───────────────────────────────────────────────────
  const diffLabel = (d: Difficulty): string => {
    if (d === "easy") {
      return t("sdkEasy");
    }
    if (d === "medium") {
      return t("sdkMedium");
    }
    return t("sdkHard");
  };

  const diffColor = (d: Difficulty): string => {
    if (d === "easy") {
      return theme.successBorder;
    }
    if (d === "medium") {
      return theme.warning;
    }
    return theme.danger;
  };

  // =========================================================================
  // RENDER: Idle
  // =========================================================================

  if (phase === "idle") {
    return (
      <View
        style={[styles.centerContainer, { backgroundColor: theme.background }]}
      >
        <Text style={[styles.idleTitle, { color: theme.text }]}>
          {t("gameSudokuName")}
        </Text>
        <Text style={[styles.idleDesc, { color: theme.mutedText }]}>
          {t("gameSudokuDescription")}
        </Text>
        <Pressable
          onPress={() => {
            haptic.tap();
            if (day === null) {
              setPhase("selecting");
            } else {
              startDifficulty("medium");
            }
          }}
          style={[styles.startBtn, { backgroundColor: theme.tint }]}
        >
          <Text style={[styles.startBtnText, { color: theme.onTint }]}>
            {t("gameTapToStart")}
          </Text>
        </Pressable>
      </View>
    );
  }

  // =========================================================================
  // RENDER: Difficulty selection
  // =========================================================================

  if (phase === "selecting") {
    const difficulties: Difficulty[] = ["easy", "medium", "hard"];
    return (
      <View
        style={[styles.centerContainer, { backgroundColor: theme.background }]}
      >
        <Text style={[styles.selectTitle, { color: theme.text }]}>
          {t("sdkSelectDifficulty")}
        </Text>
        <RNView style={styles.diffRow}>
          {difficulties.map((d) => (
            <Pressable
              accessibilityLabel={diffLabel(d)}
              accessibilityRole="button"
              key={d}
              onPress={() => startDifficulty(d)}
              style={[
                styles.diffBtn,
                {
                  backgroundColor: theme.card,
                  borderColor: diffColor(d),
                  borderWidth: 2,
                },
              ]}
            >
              <Text style={[styles.diffBtnLabel, { color: diffColor(d) }]}>
                {diffLabel(d)}
              </Text>
              <Text style={[styles.diffBtnSub, { color: theme.mutedText }]}>
                ~
                {t("minutesShort", {
                  minutes: DIFFICULTY_MINUTES[d],
                })}
              </Text>
            </Pressable>
          ))}
        </RNView>
        <Pressable
          onPress={() => {
            haptic.tap();
            setPhase("idle");
          }}
        >
          <Text style={[styles.backLink, { color: theme.mutedText }]}>
            {t("gameQuit")}
          </Text>
        </Pressable>
      </View>
    );
  }

  // =========================================================================
  // RENDER: Playing / Paused / Over
  // =========================================================================

  const isInteractive = phase === "playing";

  return (
    <A11yOverlayScope>
      <View style={[styles.screen, { backgroundColor: theme.background }]}>
        <A11yOverlayContent style={styles.playContainer}>
          {/* ── HUD ── */}
          <RNView style={styles.hudRow}>
            {selectedDifficulty === null ? null : (
              <RNView
                style={[
                  styles.diffChip,
                  {
                    backgroundColor: `${diffColor(selectedDifficulty)}22`,
                    borderColor: diffColor(selectedDifficulty),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.diffChipText,
                    { color: diffColor(selectedDifficulty) },
                  ]}
                >
                  {diffLabel(selectedDifficulty)}
                </Text>
              </RNView>
            )}

            <RNView style={styles.hudRight}>
              <RNView
                style={[
                  styles.hudStat,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.hudStatLabel, { color: theme.mutedText }]}>
                  {t("sdkTime")}
                </Text>
                <Text style={[styles.hudStatValue, { color: theme.text }]}>
                  {formatTime(elapsedSeconds)}
                </Text>
              </RNView>

              <RNView
                style={[
                  styles.hudStat,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.hudStatLabel, { color: theme.mutedText }]}>
                  {t("sdkHints")}
                </Text>
                <Text style={[styles.hudStatValue, { color: theme.text }]}>
                  {hintsLeft}/3
                </Text>
              </RNView>

              <GameControls
                isPaused={phase === "paused"}
                onPause={handlePause}
                onReset={resetToIdle}
              />
            </RNView>
          </RNView>

          {/* ── Grid ── */}
          <Animated.View
            style={[
              styles.grid,
              {
                borderBottomWidth: 2,
                borderColor: theme.text,
                borderLeftWidth: 2,
                borderRightWidth: 2,
                borderTopWidth: 2,
                transform: [{ translateX: gridShake }],
                width: cellSize * 9 + 4, // + left/right outer borders (RN counts borders in width)
              },
            ]}
          >
            {board.map((value, idx) => {
              const isClue = clues[idx] !== 0;
              const isError = errors.has(idx);
              const isSelected = selectedCell === idx;
              const isPeerCell =
                selectedCell !== null &&
                selectedCell !== idx &&
                isPeer(selectedCell, idx);
              const isMatchingNumber =
                selectedCell !== null &&
                value !== 0 &&
                board[selectedCell] !== 0 &&
                value === board[selectedCell] &&
                idx !== selectedCell;

              let cellBg = theme.background;
              if (isSelected) {
                cellBg = `${theme.tint}44`;
              } else if (isMatchingNumber) {
                cellBg = `${theme.tint}22`;
              } else if (isPeerCell) {
                cellBg = theme.surface;
              }

              let textColor = theme.text;
              if (isError) {
                textColor = theme.danger;
              } else if (!isClue && value !== 0) {
                textColor = theme.tint;
              }

              const borderRightWidth = getCellBorderRight(idx);
              const borderBottomWidth = getCellBorderBottom(idx);

              return (
                <AnimatedPressable
                  disabled={isClue || !isInteractive}
                  key={idx}
                  onPress={() => handleCellPress(idx)}
                  style={{
                    alignItems: "center",
                    backgroundColor: cellBg,
                    borderBottomColor:
                      borderBottomWidth === 2 ? theme.text : theme.border,
                    borderBottomWidth,
                    borderRightColor:
                      borderRightWidth === 2 ? theme.text : theme.border,
                    borderRightWidth,
                    height: cellSize,
                    justifyContent: "center",
                    transform: isSelected
                      ? [{ scale: selectPulse }]
                      : undefined,
                    width: cellSize,
                  }}
                >
                  {value === 0 ? null : (
                    <Text
                      maxFontSizeMultiplier={CELL_FONT_SCALE}
                      style={{
                        color: textColor,
                        fontSize: cellSize > 38 ? FontSize.md : FontSize.sm,
                        fontWeight: isClue ? FontWeight.black : FontWeight.bold,
                      }}
                    >
                      {value}
                    </Text>
                  )}
                </AnimatedPressable>
              );
            })}
          </Animated.View>

          {/* ── Numpad ── */}
          <RNView style={styles.numpad}>
            {([1, 2, 3, 4, 5, 6, 7, 8, 9] as const).map((n) => (
              <BouncyPressable
                disabled={!isInteractive || selectedCell === null}
                key={n}
                onPress={() => handleNumberInput(n)}
                style={[
                  styles.numBtn,
                  {
                    backgroundColor: theme.card,
                    borderColor: theme.border,
                    opacity: !isInteractive || selectedCell === null ? 0.4 : 1,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={CELL_FONT_SCALE}
                  style={[styles.numBtnText, { color: theme.text }]}
                >
                  {n}
                </Text>
              </BouncyPressable>
            ))}

            {/* Erase button */}
            <BouncyPressable
              disabled={!isInteractive || selectedCell === null}
              onPress={handleErase}
              style={[
                styles.numBtn,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                  opacity: !isInteractive || selectedCell === null ? 0.4 : 1,
                },
              ]}
            >
              <Text
                maxFontSizeMultiplier={CELL_FONT_SCALE}
                style={[styles.numBtnText, { color: theme.mutedText }]}
              >
                ✕
              </Text>
            </BouncyPressable>
          </RNView>

          {/* A full board that isn't solved waits silently otherwise — say so. */}
          {phase === "playing" &&
          errors.size > 0 &&
          board.length === 81 &&
          board.every((v) => v !== 0) ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.fixErrors, { color: theme.danger }]}
            >
              {t("sdkFixErrors", { count: errors.size })}
            </Text>
          ) : null}

          {/* ── Hint button ── */}
          <Pressable
            disabled={!isInteractive || hintsLeft <= 0}
            onPress={handleHint}
            style={[
              styles.hintBtn,
              {
                backgroundColor:
                  hintsLeft > 0 ? `${theme.tint}18` : theme.surface,
                borderColor: hintsLeft > 0 ? theme.tint : theme.border,
                opacity: !isInteractive || hintsLeft <= 0 ? 0.5 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.hintBtnText,
                { color: hintsLeft > 0 ? theme.tint : theme.mutedText },
              ]}
            >
              {t("sdkHintsLeft", { count: hintsLeft })}
            </Text>
          </Pressable>
        </A11yOverlayContent>
        {/* ── Pause overlay ── */}
        <GamePauseOverlay
          onRestart={resetToIdle}
          onResume={handleResume}
          visible={phase === "paused"}
        />

        {/* ── Result overlay ── */}
        {phase === "over" && result !== null ? (
          <GameResult
            best={result.best}
            isNewBest={result.isNewBest}
            last={result.previousLast}
            onPlayAgain={resetToIdle}
            score={Math.max(500, 5000 - elapsedSeconds * 8 - hintsUsed * 200)}
            streak={result.currentStreak > 0 ? result.currentStreak : undefined}
            subtitle={
              selectedDifficulty === null
                ? formatTime(elapsedSeconds)
                : `${formatTime(elapsedSeconds)} · ${diffLabel(selectedDifficulty)}`
            }
            title={t("sdkCongrats")}
          />
        ) : null}
      </View>
    </A11yOverlayScope>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  backLink: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  // ── Idle / Select ──────────────────────────────────────────────────────
  centerContainer: {
    alignItems: "center",
    flex: 1,
    gap: Spacing.xl,
    justifyContent: "center",
    paddingHorizontal: Spacing["2xl"],
  },
  diffBtn: {
    alignItems: "center",
    borderRadius: Radius.card,
    flex: 1,
    gap: Spacing.xs,
    minWidth: 88,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.lg,
  },
  diffBtnLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.black,
    letterSpacing: 0.5,
  },
  diffBtnSub: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  diffChip: {
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
  },
  diffChipText: {
    ...TextStyle.chipLabel,
    textTransform: "uppercase",
  },
  diffRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  fixErrors: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    marginTop: Spacing.sm,
    textAlign: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  hintBtn: {
    borderRadius: Radius.button,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
  },
  hintBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.3,
  },
  hudRight: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: Spacing.sm,
    justifyContent: "flex-end",
  },
  hudRow: {
    alignItems: "center",
    alignSelf: "stretch",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  hudStat: {
    alignItems: "center",
    borderRadius: Radius.card,
    borderWidth: 1,
    minWidth: 56,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  hudStatLabel: {
    ...TextStyle.statLabel,
  },
  hudStatValue: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.black,
    letterSpacing: 0.5,
  },
  idleDesc: {
    fontSize: FontSize.base,
    lineHeight: FontSize.base * 1.5,
    maxWidth: 280,
    textAlign: "center",
  },
  idleTitle: {
    fontSize: FontSize["2xl"],
    fontWeight: FontWeight.black,
    letterSpacing: 1,
    textAlign: "center",
  },
  numBtn: {
    alignItems: "center",
    borderRadius: Radius.sm,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 40,
  },
  numBtnText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  numpad: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    justifyContent: "center",
    paddingHorizontal: Spacing.xs,
  },

  // ── Playing ────────────────────────────────────────────────────────────
  playContainer: {
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  screen: { flex: 1 },
  selectTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.black,
    letterSpacing: 0.5,
    textAlign: "center",
  },
  startBtn: {
    borderRadius: Radius.button,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing["4xl"],
    paddingVertical: Spacing.lg,
  },
  startBtnText: {
    ...TextStyle.buttonPrimary,
  },
});
