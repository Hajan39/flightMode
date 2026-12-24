/** Scheme helpers without React or store imports, shared by `useColorScheme` and tests. */
export type ResolvedScheme = "light" | "dark" | "crazy" | "midnight" | "sunset";

/** Plus themes need the FlightMode Plus entitlement. */
export const PLUS_THEMES: ReadonlySet<string> = new Set(["midnight", "sunset"]);

/** The free scheme a Plus theme derives from (for per-scheme color overrides). */
export function baseScheme(scheme: ResolvedScheme): "light" | "dark" | "crazy" {
  return PLUS_THEMES.has(scheme)
    ? "dark"
    : (scheme as "light" | "dark" | "crazy");
}
