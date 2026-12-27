import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { isKidsModeOn } from "@/store/useSettingsStore";
import {
  enablePersistRecovery,
  safePersistOptions,
} from "@/utils/persistStorage";

/** Results kept (about a year); older days are dropped. */
const MAX_RESULTS = 400;

interface DailyState {
  /** Saves the first finished attempt of a day; later ones are practice. */
  recordDaily: (day: number, score: number) => void;
  /** Daily game number → score of the first finished attempt. */
  results: Record<string, number>;
}

export const useDailyStore = create<DailyState>()(
  persist(
    (set, get) => ({
      recordDaily: (day, score) => {
        if (isKidsModeOn() || get().results[String(day)] !== undefined) {
          return;
        }
        const all = { ...get().results, [String(day)]: score };
        const kept = Object.entries(all)
          .sort((a, b) => Number(b[0]) - Number(a[0]))
          .slice(0, MAX_RESULTS);
        set({ results: Object.fromEntries(kept) });
      },
      results: {},
    }),
    safePersistOptions(() => AsyncStorage, { name: "daily" })
  )
);
enablePersistRecovery(useDailyStore);
