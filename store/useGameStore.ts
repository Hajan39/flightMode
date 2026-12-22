import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isKidsModeOn } from "@/store/useSettingsStore";
import type { GameProgress, GameProgressUpdate } from "@/types/game";
import { captureAnalyticsEvent } from "@/utils/analytics";
import { trackFirstSessionCompleted } from "@/utils/firstSession";
import {
  enablePersistRecovery,
  safePersistOptions,
} from "@/utils/persistStorage";

interface UpdateOptions {
  /** Merge per-level star results for games like Stack Sort. */
  levelStarsPatch?: Record<string, number>;
  /**
   * Whether this play counts toward the streak.
   * - `true` → increment streak.
   * - `false` → reset streak to 0.
   * - `undefined` → defaults to `true` when score > 0, otherwise `false`.
   */
  won?: boolean;
}

interface GameState {
  progress: Record<string, GameProgress>;
  resetGameProgress: (gameId: string) => void;
  updateProgress: (
    gameId: string,
    score: number,
    opts?: UpdateOptions
  ) => GameProgressUpdate;
}

/** Highest Duel Dice score under the pre-v4 wins*10+total scale (10 rounds). */
const OLD_DICE_MAX = 10 * 10 + 60;

/** v4 migration: keep a Duel Dice score only if it can't be an old-scale one. */
function keepNewDiceScore(score: number): number {
  return score > OLD_DICE_MAX ? score : 0;
}

function normalize(
  p: Partial<GameProgress> | undefined,
  gameId: string
): GameProgress {
  return {
    bestStreak: p?.bestStreak ?? 0,
    currentStreak: p?.currentStreak ?? 0,
    gameId,
    highScore: p?.highScore ?? 0,
    lastPlayed: p?.lastPlayed ?? 0,
    lastScore: p?.lastScore ?? 0,
    levelStars: p?.levelStars ?? {},
    timesPlayed: p?.timesPlayed ?? 0,
  };
}

function normalizeStackSort(progress: GameProgress): GameProgress {
  if (progress.gameId !== "stack-sort") {
    return progress;
  }

  const levelStars = { ...(progress.levelStars ?? {}) };
  const decodeScore = (score: number) => {
    if (score < 100) {
      return score;
    }
    const stars = Math.max(1, Math.min(3, Math.floor(score / 100)));
    const level = score % 100;
    if (level > 0) {
      levelStars[String(level)] = Math.max(
        levelStars[String(level)] ?? 0,
        stars
      );
    }
    return stars;
  };

  return {
    ...progress,
    highScore: decodeScore(progress.highScore),
    lastScore: decodeScore(progress.lastScore),
    levelStars,
  };
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      progress: {},
      resetGameProgress: (gameId) => {
        set((state) => {
          const { [gameId]: _removed, ...rest } = state.progress;
          return { progress: rest };
        });
      },
      updateProgress: (gameId, score, opts) => {
        const existing = normalizeStackSort(
          normalize(get().progress[gameId], gameId)
        );
        if (isKidsModeOn()) {
          // Kids mode: a child's play never touches the parent's stats,
          // streaks, achievements or analytics. Kid variants don't call this
          // at all; this is the safety net. Report the unchanged progress.
          return {
            best: existing.highScore,
            bestStreak: existing.bestStreak,
            currentStreak: existing.currentStreak,
            isNewBest: false,
            last: existing.lastScore,
            previousBest: existing.highScore,
            previousLast:
              existing.timesPlayed > 0 ? existing.lastScore : undefined,
            timesPlayed: existing.timesPlayed,
          };
        }
        const previousBest = existing.highScore;
        const isNewBest = score > previousBest;
        const won = opts?.won ?? score > 0;
        const currentStreak = won ? existing.currentStreak + 1 : 0;
        const bestStreak = Math.max(existing.bestStreak, currentStreak);
        const levelStarsPatch = opts?.levelStarsPatch ?? {};
        const levelStars = { ...(existing.levelStars ?? {}) };
        for (const [levelKey, stars] of Object.entries(levelStarsPatch)) {
          levelStars[levelKey] = Math.max(levelStars[levelKey] ?? 0, stars);
        }

        const next: GameProgress = {
          bestStreak,
          currentStreak,
          gameId,
          highScore: Math.max(score, previousBest),
          lastPlayed: Date.now(),
          lastScore: score,
          levelStars,
          timesPlayed: existing.timesPlayed + 1,
        };

        set((state) => ({
          progress: { ...state.progress, [gameId]: next },
        }));

        captureAnalyticsEvent("game_finish", {
          game_id: gameId,
          is_new_best: isNewBest,
          score,
          streak: currentStreak,
        });
        trackFirstSessionCompleted("game");
        const { useAchievementStore } = require("@/store/useAchievementStore");
        useAchievementStore.getState().checkAndUnlock();

        return {
          best: next.highScore,
          bestStreak,
          currentStreak,
          isNewBest,
          last: score,
          previousBest,
          previousLast:
            existing.timesPlayed > 0 ? existing.lastScore : undefined,
          timesPlayed: next.timesPlayed,
        };
      },
    }),
    safePersistOptions(() => AsyncStorage, {
      migrate: (persisted: unknown, fromVersion) => {
        if (!persisted || typeof persisted !== "object") {
          return persisted;
        }
        const data = persisted as { progress?: Record<string, unknown> };
        if (fromVersion >= 4 || !data.progress) {
          return persisted;
        }
        const migrated: Record<string, GameProgress> = {};
        for (const [id, raw] of Object.entries(data.progress)) {
          // v1/v2 → v3: normalize + decode legacy stack-sort scores.
          let entry =
            fromVersion < 3
              ? normalizeStackSort(normalize(raw as Partial<GameProgress>, id))
              : (raw as GameProgress);
          // v3 → v4: duel-dice switched its score from wins*10+total to
          // wins*61+total while persist was still v3, so a v3 entry may hold
          // either. Old scores can't exceed 10*10+60 = 160 (10 rounds, ≤60
          // pips); anything above is provably new and kept. The rest is
          // ambiguous (a new-format score ≤160 means ≤2 round wins) and reset;
          // times played and streaks stay.
          if (id === "duel-dice") {
            const dice = normalize(entry, id);
            entry = {
              ...dice,
              highScore: keepNewDiceScore(dice.highScore),
              lastScore: keepNewDiceScore(dice.lastScore),
            };
          }
          migrated[id] = entry;
        }
        return { ...data, progress: migrated };
      },
      name: "game_progress",
      version: 4,
    })
  )
);
enablePersistRecovery(useGameStore);
