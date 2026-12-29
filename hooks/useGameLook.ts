import { createContext, useContext } from "react";

import { type GameLook, gameLook } from "@/constants/GameLooks";

const GameIdContext = createContext<string | null>(null);

/** Set by the game host, so shared game components know whose colours to use. */
export const GameIdProvider = GameIdContext.Provider;

/** Colours and picture of the game on the screen (blue outside the host). */
export function useGameLook(): GameLook {
  return gameLook(useContext(GameIdContext));
}
