import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Pressable, View as RNView, StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameArt from "@/components/GameArt";
import GameControls from "@/components/GameControls";
import GameCountdown from "@/components/GameCountdown";
import GamePauseOverlay from "@/components/GamePauseOverlay";
import GameResult from "@/components/GameResult";
import PictureText from "@/components/PictureText";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { GAME_LOOKS, ON_LOOK } from "@/constants/GameLooks";
import { useAutoPause } from "@/hooks/useAutoPause";
import { useGameDimensions } from "@/hooks/useGameDimensions";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";

const LOOK = GAME_LOOKS["whack-mole"];

const GAME_DURATION_MS = 30_000;
const GRID_SIZE = 9;
const CELL_GAP = 10;
const MIN_CELL = 44;
// Stack header, controls, time bar, stats, gaps and padding around the grid.
const GRID_RESERVED_HEIGHT = 261;

// Mole display duration: starts at 1400ms, linearly drops to 700ms at end
function getMoleDurationMs(elapsedMs: number): number {
  const progress = Math.min(1, elapsedMs / GAME_DURATION_MS);
  return Math.round(1400 - progress * 700);
}

// How many moles to show at once based on time remaining
function getMoleCount(remainingMs: number): number {
  if (remainingMs <= 8000) {
    return 3;
  }
  if (remainingMs <= 15_000) {
    return 2;
  }
  return 1;
}

type Phase = "idle" | "countdown" | "running" | "paused" | "over";

interface MoleState {
  cellIndex: number;
  expiresAt: number; // wall-clock ms when mole disappears
  id: number; // unique id to distinguish moles
}

export default function WhackMoleGame() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const updateProgress = useGameStore((s) => s.updateProgress);
  const storedBest = useGameStore(
    (s) => s.progress["whack-mole"]?.highScore ?? 0
  );
  const { t } = useTranslation();
  const haptic = useHaptic();
  const { height: screenHeight, width: screenWidth } = useGameDimensions();
  const insets = useContext(SafeAreaInsetsContext);
  const insetsHeight = (insets?.top ?? 0) + (insets?.bottom ?? 0);
  // 3 columns, 10px gap, 20px screen padding either side — fixed size so
  // cells don't collapse/jump when a mole's text content mounts. Capped by the
  // height left under the stats so the bottom row stays on short screens.
  const gridWidth = screenWidth - 40;
  const gridHeight = screenHeight - insetsHeight - GRID_RESERVED_HEIGHT;
  const cellSize = Math.max(
    MIN_CELL,
    Math.floor((Math.min(gridWidth, gridHeight) - CELL_GAP * 2) / 3)
  );

  const [phase, setPhase] = useState<Phase>("idle");
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [score, setScore] = useState(0);
  const [activeMoles, setActiveMoles] = useState<MoleState[]>([]);
  const [progressInfo, setProgressInfo] = useState<GameProgressUpdate | null>(
    null
  );

  const scoreRef = useRef(0);
  const endTimeRef = useRef<number | null>(null);
  const moleIdRef = useRef(0);
  const activeMolesRef = useRef<MoleState[]>([]);
  const phaseRef = useRef<Phase>("idle");
  const pauseStartRef = useRef<number | null>(null);
  const tickIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const moleSpawnTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  // activeMolesRef / phaseRef are written right where the state changes (not
  // synced during render): two spawn timers firing in one batch would both
  // read the pre-render list and double-spawn.

  const clearAllMoleTimers = useCallback(() => {
    for (const timer of moleSpawnTimersRef.current.values()) {
      clearTimeout(timer);
    }
    moleSpawnTimersRef.current.clear();
  }, []);

  // Pick a random available cell (not occupied by any active mole)
  const pickFreeCell = useCallback((occupied: number[]): number | null => {
    const available: number[] = [];
    for (let i = 0; i < GRID_SIZE; i += 1) {
      if (!occupied.includes(i)) {
        available.push(i);
      }
    }
    if (available.length === 0) {
      return null;
    }
    return available[Math.floor(Math.random() * available.length)];
  }, []);

  const spawnMole = useCallback(
    (delayMs = 0) => {
      const timerId = setTimeout(() => {
        if (phaseRef.current !== "running") {
          return;
        }

        const endTime = endTimeRef.current;
        if (!endTime) {
          return;
        }
        const now = Date.now();
        const remainingMs = endTime - now;
        const elapsedMs = GAME_DURATION_MS - remainingMs;

        if (remainingMs <= 0) {
          return;
        }

        const currentMoles = activeMolesRef.current;
        const targetCount = getMoleCount(remainingMs);

        // Don't spawn if already at or above target count
        if (currentMoles.length >= targetCount) {
          return;
        }

        const occupied = currentMoles.map((m) => m.cellIndex);
        const cellIndex = pickFreeCell(occupied);
        if (cellIndex === null) {
          return;
        }

        const moleDuration = getMoleDurationMs(elapsedMs);
        moleIdRef.current += 1;
        const moleId = moleIdRef.current;
        const expiresAt = now + moleDuration;

        const newMole: MoleState = { cellIndex, expiresAt, id: moleId };

        activeMolesRef.current = [...currentMoles, newMole];
        setActiveMoles(activeMolesRef.current);

        // Schedule mole expiry
        const expireTimerId = setTimeout(() => {
          if (phaseRef.current !== "running") {
            return;
          }
          activeMolesRef.current = activeMolesRef.current.filter(
            (m) => m.id !== moleId
          );
          setActiveMoles(activeMolesRef.current);
          // Spawn a replacement after a short gap
          spawnMole(150);
        }, moleDuration);

        moleSpawnTimersRef.current.set(moleId, expireTimerId);
      }, delayMs);

      // Track main spawn delay timer too (use negative id to distinguish)
      moleIdRef.current += 1;
      const trackId = -moleIdRef.current;
      moleSpawnTimersRef.current.set(trackId, timerId);
    },
    [pickFreeCell]
  );

  // Main game tick: update countdown and check for game-over
  useEffect(() => {
    if (phase !== "running") {
      return;
    }

    const tick = () => {
      const endTime = endTimeRef.current;
      // Ref guard: until the "over" render clears this interval, a later
      // tick must not record the run again.
      if (!endTime || phaseRef.current !== "running") {
        return;
      }

      const remainingMs = endTime - Date.now();
      const nextSecondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
      setSecondsLeft(nextSecondsLeft);

      if (remainingMs <= 0) {
        haptic.heavy();
        const info = updateProgress("whack-mole", scoreRef.current);
        setProgressInfo(info);
        activeMolesRef.current = [];
        setActiveMoles([]);
        phaseRef.current = "over";
        setPhase("over");
      }
    };

    tick();
    const interval = setInterval(tick, 100);
    tickIntervalRef.current = interval;

    return () => {
      clearInterval(interval);
      tickIntervalRef.current = null;
    };
  }, [phase, updateProgress, haptic]);

  // Spawn initial mole(s) when game starts; also manage mole count as time decreases
  useEffect(() => {
    if (phase !== "running") {
      return;
    }

    // Spawn initial mole immediately
    spawnMole(0);

    // Periodically check if we need more moles (for the count-increase thresholds)
    const checkInterval = setInterval(() => {
      if (phaseRef.current !== "running") {
        return;
      }
      const endTime = endTimeRef.current;
      if (!endTime) {
        return;
      }
      const remainingMs = endTime - Date.now();
      const targetCount = getMoleCount(remainingMs);
      const currentCount = activeMolesRef.current.length;
      if (currentCount < targetCount) {
        spawnMole(0);
      }
    }, 500);

    return () => clearInterval(checkInterval);
  }, [phase, spawnMole]);

  const handleMoleTap = useCallback(
    (moleId: number) => {
      if (phaseRef.current !== "running") {
        return;
      }

      // Remove the expiry timer for this mole
      const timer = moleSpawnTimersRef.current.get(moleId);
      if (timer) {
        clearTimeout(timer);
        moleSpawnTimersRef.current.delete(moleId);
      }

      haptic.success();
      scoreRef.current += 1;
      setScore(scoreRef.current);
      activeMolesRef.current = activeMolesRef.current.filter(
        (m) => m.id !== moleId
      );
      setActiveMoles(activeMolesRef.current);

      // Spawn replacement after brief gap
      spawnMole(200);
    },
    [haptic, spawnMole]
  );

  const startGame = () => {
    scoreRef.current = 0;
    moleIdRef.current = 0;
    endTimeRef.current = null;
    setScore(0);
    setSecondsLeft(30);
    activeMolesRef.current = [];
    setActiveMoles([]);
    setProgressInfo(null);
    phaseRef.current = "countdown";
    setPhase("countdown");
  };

  const handleReset = () => {
    clearAllMoleTimers();
    if (tickIntervalRef.current) {
      clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
    scoreRef.current = 0;
    moleIdRef.current = 0;
    endTimeRef.current = null;
    setScore(0);
    setSecondsLeft(30);
    activeMolesRef.current = [];
    setActiveMoles([]);
    setProgressInfo(null);
    phaseRef.current = "idle";
    setPhase("idle");
  };

  const handlePause = () => {
    // The ref, not state: the timer tick may have just set "over" without a
    // re-render yet, and resuming from a stale "paused" would restart it.
    if (phaseRef.current !== "running") {
      return;
    }
    pauseStartRef.current = Date.now();
    clearAllMoleTimers();
    phaseRef.current = "paused";
    setPhase("paused");
  };

  // Leaving the app (home, call, lock) pauses; the player resumes by hand.
  useAutoPause(handlePause, phase === "running");

  const handleResume = () => {
    if (phaseRef.current !== "paused") {
      return;
    }
    const pausedMs =
      pauseStartRef.current === null ? 0 : Date.now() - pauseStartRef.current;
    pauseStartRef.current = null;
    if (endTimeRef.current !== null) {
      endTimeRef.current += pausedMs;
    }
    // Shift mole deadlines by the pause duration and reschedule their expiry
    const now = Date.now();
    const shiftedMoles = activeMolesRef.current.map((m) => ({
      ...m,
      expiresAt: m.expiresAt + pausedMs,
    }));
    for (const mole of shiftedMoles) {
      const expireTimerId = setTimeout(
        () => {
          if (phaseRef.current !== "running") {
            return;
          }
          activeMolesRef.current = activeMolesRef.current.filter(
            (m) => m.id !== mole.id
          );
          setActiveMoles(activeMolesRef.current);
          // Spawn a replacement after a short gap
          spawnMole(150);
        },
        Math.max(0, mole.expiresAt - now)
      );
      moleSpawnTimersRef.current.set(mole.id, expireTimerId);
    }
    activeMolesRef.current = shiftedMoles;
    setActiveMoles(shiftedMoles);
    phaseRef.current = "running";
    setPhase("running");
  };

  // Clean up on unmount
  useEffect(
    () => () => {
      clearAllMoleTimers();
      if (tickIntervalRef.current) {
        clearInterval(tickIntervalRef.current);
      }
    },
    [clearAllMoleTimers]
  );

  const progress = secondsLeft / 30;
  const isRunning = phase === "running";
  const activeMoleSet = new Set(activeMoles.map((m) => m.cellIndex));
  const moleByCell = new Map(activeMoles.map((m) => [m.cellIndex, m]));

  return (
    <A11yOverlayScope>
      <View style={styles.screen}>
        <A11yOverlayContent style={styles.root}>
          {/* Header row */}
          <RNView style={styles.headerRow}>
            <RNView style={[styles.bestPill, { backgroundColor: theme.card }]}>
              <Text style={[styles.bestLabel, { color: theme.mutedText }]}>
                {t("gameBest")}
              </Text>
              <Text style={[styles.bestValue, { color: theme.tint }]}>
                {storedBest}
              </Text>
            </RNView>
            <GameControls
              isPaused={phase === "paused"}
              onPause={
                isRunning || phase === "paused" ? handlePause : undefined
              }
              onReset={phase === "idle" ? undefined : handleReset}
            />
          </RNView>

          {/* Time bar */}
          <RNView style={[styles.timeTrack, { backgroundColor: theme.card }]}>
            <RNView
              style={[
                styles.timeFill,
                {
                  backgroundColor: secondsLeft <= 5 ? theme.danger : theme.tint,
                  flex: progress,
                },
              ]}
            />
          </RNView>

          {/* Stats */}
          <RNView style={styles.statsRow}>
            <RNView style={styles.statBlock}>
              <Text style={[styles.statLabel, { color: theme.mutedText }]}>
                {t("whackTime")}
              </Text>
              <Text style={[styles.statValue, { color: theme.text }]}>
                {secondsLeft}s
              </Text>
            </RNView>
            <RNView
              style={[styles.statDivider, { backgroundColor: theme.border }]}
            />
            <RNView style={styles.statBlock}>
              <Text style={[styles.statLabel, { color: theme.mutedText }]}>
                {t("whackScore")}
              </Text>
              <Text style={[styles.statValue, { color: theme.tint }]}>
                {score}
              </Text>
            </RNView>
          </RNView>

          {/* Grid */}
          {phase === "idle" ? (
            <Pressable
              accessibilityLabel={t("gameTapToStart")}
              accessibilityRole="button"
              onPress={startGame}
              style={[
                styles.idleArea,
                { backgroundColor: LOOK.color, borderColor: LOOK.edge },
              ]}
            >
              <GameArt look={LOOK} />
              <Text style={[styles.idleLabel, { color: ON_LOOK }]}>
                {t("gameTapToStart")}
              </Text>
            </Pressable>
          ) : (
            <RNView
              style={[
                styles.grid,
                // Exactly 3 columns, even when the height limits the cells.
                { width: cellSize * 3 + CELL_GAP * 2 },
              ]}
            >
              {Array.from({ length: GRID_SIZE }, (_, i) => {
                const isActive = activeMoleSet.has(i);
                const mole = moleByCell.get(i);
                return (
                  <Pressable
                    disabled={!isActive || phase !== "running"}
                    key={i}
                    onPress={
                      isActive && mole
                        ? () => handleMoleTap(mole.id)
                        : undefined
                    }
                    style={[
                      styles.cell,
                      {
                        backgroundColor: isActive ? theme.tint : theme.card,
                        borderColor: isActive ? theme.tint : theme.border,
                        height: cellSize,
                        width: cellSize,
                      },
                    ]}
                  >
                    {isActive ? (
                      <PictureText style={styles.moleEmoji}>🐹</PictureText>
                    ) : null}
                  </Pressable>
                );
              })}
            </RNView>
          )}
        </A11yOverlayContent>

        {phase === "countdown" && (
          <GameCountdown
            onComplete={() => {
              endTimeRef.current = Date.now() + GAME_DURATION_MS;
              setSecondsLeft(30);
              phaseRef.current = "running";
              setPhase("running");
            }}
          />
        )}

        <GamePauseOverlay
          onRestart={() => {
            handleReset();
            startGame();
          }}
          onResume={handleResume}
          visible={phase === "paused"}
        />

        {phase === "over" && (
          <GameResult
            best={progressInfo?.best ?? storedBest}
            isNewBest={progressInfo?.isNewBest}
            last={progressInfo?.previousLast}
            onPlayAgain={startGame}
            score={score}
            streak={progressInfo?.currentStreak}
            title={t("gameWhackMoleName")}
          />
        )}
      </View>
    </A11yOverlayScope>
  );
}

const styles = StyleSheet.create({
  bestLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  bestPill: {
    alignItems: "baseline",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bestValue: { fontSize: 16, fontWeight: "900" },
  cell: {
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1.5,
    justifyContent: "center",
  },
  // Grid
  grid: {
    alignContent: "center",
    alignSelf: "center",
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: CELL_GAP,
    justifyContent: "center",
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  // Idle screen
  idleArea: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1.5,
    flex: 1,
    gap: 12,
    justifyContent: "center",
  },
  idleLabel: {
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  moleEmoji: { fontSize: 42 },
  root: { flex: 1, gap: 16, padding: 20 },
  screen: { flex: 1 },
  statBlock: { alignItems: "center", flex: 1, gap: 4 },
  statDivider: { height: 50, width: 1 },
  statLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  statsRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
  },
  statValue: { fontSize: 40, fontWeight: "900", letterSpacing: -1 },
  timeFill: { borderRadius: 999 },
  timeTrack: {
    borderRadius: 999,
    flexDirection: "row",
    height: 6,
    overflow: "hidden",
  },
});
