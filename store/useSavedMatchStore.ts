import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Opponent } from "@/components/versus/VersusMenu";
import {
  enablePersistRecovery,
  safePersistOptions,
} from "@/utils/persistStorage";
import type { SavedMove } from "@/utils/savedMatch";

export interface SavedMatch {
  /** Every move from the start; the position is rebuilt by playing them. */
  moves: readonly SavedMove[];
  opponent: Opponent;
}

interface SavedMatchState {
  /** Forgets the game, e.g. once it is finished. */
  clearMatch: (gameId: string) => void;
  /** Game id → its one unfinished game. */
  matches: Record<string, SavedMatch>;
  saveMatch: (gameId: string, match: SavedMatch) => void;
}

/** Unfinished board games (chess, draughts), so they survive leaving. */
export const useSavedMatchStore = create<SavedMatchState>()(
  persist(
    (set, get) => ({
      clearMatch: (gameId) => {
        const { [gameId]: gone, ...matches } = get().matches;
        if (gone) {
          set({ matches });
        }
      },
      matches: {},
      saveMatch: (gameId, match) =>
        set({ matches: { ...get().matches, [gameId]: match } }),
    }),
    safePersistOptions(() => AsyncStorage, { name: "saved_matches" })
  )
);
enablePersistRecovery(useSavedMatchStore);
