/**
 * Colours of a game with a picture on its start screen (`GameHero`), the same
 * in every theme. White text on `color` is AA (tested).
 */
export interface GameLook {
  /** Main fill: start card, buttons, result badge. */
  color: string;
  /** Darker shade: lower edge of buttons, frame of the board. */
  edge: string;
  /** Pale shade for details on `color`. */
  soft: string;
}

export const GAME_LOOKS = {
  checkers: { color: "#1f66ad", edge: "#143f6d", soft: "#dcebfb" },
  chess: { color: "#6b46c1", edge: "#3d2580", soft: "#eee6ff" },
  darts: { color: "#b4234a", edge: "#74112b", soft: "#ffe0e8" },
  "mini-golf": { color: "#1b7d3a", edge: "#0d4a20", soft: "#d9f7c9" },
  pool: { color: "#157347", edge: "#0a4529", soft: "#d8f5e4" },
} as const satisfies Record<string, GameLook>;

/** The three strengths of the computer, the same in every game. */
export const LEVEL_LOOKS = {
  easy: { color: "#1a7f45", edge: "#0e5029", stars: 1 },
  hard: { color: "#c2263a", edge: "#7f1321", stars: 3 },
  medium: { color: "#b45309", edge: "#763405", stars: 2 },
} as const;

/** Text and icons on every fill above. */
export const ON_LOOK = "#ffffff";
