import { useSyncExternalStore } from "react";
import { useColorScheme as useColorSchemeCore } from "react-native";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useSupporterStore } from "@/store/useSupporterStore";

import { PLUS_THEMES, type ResolvedScheme } from "./colorSchemes";

const neverChanges = () => () => {
  // Nothing to unsubscribe from.
};

/**
 * False only while the web build hydrates its pre-rendered (light) pages: the
 * first client render must match them, or React keeps the light styles.
 */
const useHydrated = (): boolean =>
  useSyncExternalStore(
    neverChanges,
    () => true,
    () => false
  );

export const useColorScheme = (): ResolvedScheme => {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const plus = useSupporterStore((s) => s.plus);
  const coreScheme = useColorSchemeCore();
  const hydrated = useHydrated();
  const systemScheme: ResolvedScheme =
    hydrated && coreScheme === "dark" ? "dark" : "light";

  if (
    !themeMode ||
    themeMode === "system" ||
    (PLUS_THEMES.has(themeMode) && !plus)
  ) {
    return systemScheme;
  }
  return themeMode as ResolvedScheme;
};
