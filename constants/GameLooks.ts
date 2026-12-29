import type { PictureName } from "@/constants/Pictures";

/**
 * Colours of the app that are the same in every theme: every game has its own
 * (header, start card, tiles, result), and so have categories and tools.
 * White text on `color` is AA (tested).
 */
export interface ColorLook {
  /** Main fill: cards, headers, buttons, badges. */
  color: string;
  /** Darker shade: lower edge of buttons and cards. */
  edge: string;
  /** Pale shade for details on `color`. */
  soft: string;
}

export interface GameLook extends ColorLook {
  /** Picture of the game: the icon in the middle is also on its tile. */
  art: readonly [left: PictureName, main: PictureName, right: PictureName];
}

export const LOOKS = {
  amber: { color: "#a15c00", edge: "#6b3d00", soft: "#fff0cf" },
  blue: { color: "#1f66ad", edge: "#143f6d", soft: "#dcebfb" },
  crimson: { color: "#b4234a", edge: "#74112b", soft: "#ffe0e8" },
  green: { color: "#1b7d3a", edge: "#0d4a20", soft: "#d9f7c9" },
  indigo: { color: "#4a48c8", edge: "#2c2a86", soft: "#e6e6ff" },
  orange: { color: "#c2410c", edge: "#7c2a08", soft: "#ffe6d6" },
  pine: { color: "#157347", edge: "#0a4529", soft: "#d8f5e4" },
  pink: { color: "#be2a78", edge: "#7d174d", soft: "#ffe1f0" },
  plum: { color: "#8b2fa0", edge: "#591b68", soft: "#f9e3ff" },
  sky: { color: "#0a6fa8", edge: "#05466c", soft: "#d9f1ff" },
  teal: { color: "#0f7670", edge: "#074a46", soft: "#d3f6f2" },
  violet: { color: "#6b46c1", edge: "#3d2580", soft: "#eee6ff" },
} as const satisfies Record<string, ColorLook>;

function look(
  color: keyof typeof LOOKS,
  left: PictureName,
  main: PictureName,
  right: PictureName
): GameLook {
  return { ...LOOKS[color], art: [left, main, right] };
}

export const GAME_LOOKS = {
  "air-traffic-control": look("sky", "radar", "radio-tower", "airplane"),
  "box-breaker": look("orange", "bomb", "wall", "circle"),
  "cabin-call": look("teal", "cup-water", "bell-ring", "bag-suitcase"),
  "cabin-lights": look(
    "indigo",
    "moon-waning-crescent",
    "lightbulb-on",
    "creation"
  ),
  "cargo-blocks": look("amber", "square", "toy-brick", "square"),
  "cargo-catch": look("green", "bomb", "package-variant-closed", "basket"),
  "category-blitz": look("plum", "timer", "account-voice", "forum"),
  checkers: look("blue", "circle", "checkerboard", "crown"),
  chess: look("violet", "chess-pawn", "chess-queen", "chess-rook"),
  "color-clash": look("pink", "circle", "palette", "circle-outline"),
  "cross-air-radar": look("teal", "airplane", "radar", "crosshairs-gps"),
  "cross-code-breaker": look(
    "indigo",
    "numeric",
    "lock-question",
    "key-variant"
  ),
  "cross-liars-dice": look(
    "crimson",
    "emoticon-devil",
    "dice-multiple",
    "eye-off"
  ),
  darts: look("crimson", "arrow-projectile", "bullseye-arrow", "star"),
  "duel-connect4": look("blue", "circle", "dots-grid", "circle-outline"),
  "duel-dice": look("green", "lightning-bolt", "dice-5", "trophy"),
  "duel-emoji-find": look(
    "orange",
    "emoticon-cool",
    "magnify",
    "emoticon-excited"
  ),
  "duel-hangman": look("sky", "alphabetical-variant", "pencil", "help-circle"),
  "duel-tictactoe": look(
    "violet",
    "circle-outline",
    "close-thick",
    "circle-outline"
  ),
  "emoji-story": look(
    "pink",
    "unicorn-variant",
    "book-open-variant",
    "rocket-launch"
  ),
  "flight-path": look("blue", "airplane-takeoff", "map", "airplane-landing"),
  "higher-lower": look(
    "teal",
    "arrow-down-bold",
    "crystal-ball",
    "arrow-up-bold"
  ),
  mahjong: look("pine", "flower-tulip", "cards-diamond", "palm-tree"),
  "map-pin": look("sky", "map", "map-marker", "earth"),
  "maze-muncher": look("indigo", "ghost", "pac-man", "fruit-cherries"),
  memory: look("plum", "airplane", "cards", "airplane"),
  minesweeper: look("amber", "flag-variant", "bomb", "flag-variant"),
  "mini-golf": look("green", "golf-tee", "golf", "cactus"),
  nonogram: look("violet", "square", "image", "square-outline"),
  "number-guess": look("orange", "arrow-down-bold", "numeric", "arrow-up-bold"),
  "odd-one-out": look("teal", "duck", "owl", "duck"),
  pool: look("pine", "circle", "billiards", "billiards-rack"),
  quiz: look("indigo", "earth", "help-circle", "brain"),
  reaction: look("crimson", "gesture-tap", "lightning-bolt", "timer"),
  "runway-jam": look("sky", "truck", "airplane-takeoff", "bus-side"),
  "runway-landing": look(
    "orange",
    "weather-partly-cloudy",
    "airplane-landing",
    "target"
  ),
  "seat-neighbor": look("pink", "seat-passenger", "handshake", "forum"),
  "simon-says": look("violet", "circle", "brain", "circle-outline"),
  "sky-defense": look(
    "crimson",
    "weather-tornado",
    "shield-airplane",
    "rocket-launch"
  ),
  "sky-match": look(
    "pink",
    "white-balance-sunny",
    "diamond-stone",
    "weather-cloudy"
  ),
  "sky-math": look("blue", "plus-thick", "calculator-variant", "close-thick"),
  "sliding-puzzle": look("teal", "numeric-7-box", "puzzle", "numeric-8-box"),
  snake: look("pine", "food-apple", "snake", "food-apple"),
  solitaire: look("green", "cards-heart", "cards-playing", "cards-spade"),
  "split-duel": look(
    "orange",
    "hand-pointing-left",
    "sword-cross",
    "hand-pointing-right"
  ),
  "stack-sort": look("plum", "numeric-2-box", "layers-triple", "numeric-1-box"),
  sudoku: look("blue", "numeric-9-box", "grid", "numeric-3-box"),
  "sun-moon": look(
    "amber",
    "white-balance-sunny",
    "theme-light-dark",
    "moon-waning-crescent"
  ),
  "tilt-balance": look("sky", "weather-tornado", "scale-balance", "circle"),
  "twenty-forty-eight": look(
    "orange",
    "numeric-2-box",
    "view-grid",
    "numeric-4-box"
  ),
  "whack-mole": look("green", "hammer", "rodent", "hammer"),
  "word-guess": look(
    "pine",
    "square",
    "alphabetical-variant",
    "square-outline"
  ),
  "word-scramble": look(
    "plum",
    "alpha-a-box",
    "shuffle-variant",
    "alpha-b-box"
  ),
  "word-search": look(
    "violet",
    "alphabetical-variant",
    "text-search",
    "pencil"
  ),
} as const satisfies Record<string, GameLook>;

const NO_GAME = look("blue", "weather-cloudy", "controller-classic", "star");

/** Look of a game by its id (blue for an unknown one). */
export function gameLook(id: string | null | undefined): GameLook {
  return id && id in GAME_LOOKS
    ? GAME_LOOKS[id as keyof typeof GAME_LOOKS]
    : NO_GAME;
}

/** Game categories (filter chips on the Games tab). */
export const CATEGORY_LOOKS = {
  all: LOOKS.blue,
  brain: LOOKS.violet,
  multiplayer: LOOKS.pink,
  reflex: LOOKS.orange,
  strategy: LOOKS.teal,
} as const;

/** Article categories by their English name, with their icon. */
const ARTICLE_LOOKS: Record<string, { icon: string; look: ColorLook }> = {
  Aviation: { icon: "airplane", look: LOOKS.sky },
  Destinations: { icon: "location", look: LOOKS.orange },
  Health: { icon: "heart", look: LOOKS.crimson },
  Relax: { icon: "leaf", look: LOOKS.teal },
  Technology: { icon: "phone-portrait", look: LOOKS.indigo },
  "Travel Tips": { icon: "briefcase", look: LOOKS.green },
  Wellbeing: { icon: "happy", look: LOOKS.plum },
};

export function articleLook(categoryEn: string) {
  return (
    ARTICLE_LOOKS[categoryEn] ?? { icon: "document-text", look: LOOKS.blue }
  );
}

/** The three strengths of the computer, the same in every game. */
export const LEVEL_LOOKS = {
  easy: { color: "#1a7f45", edge: "#0e5029", stars: 1 },
  hard: { color: "#c2263a", edge: "#7f1321", stars: 3 },
  medium: { color: "#b45309", edge: "#763405", stars: 2 },
} as const;

/** Text and icons on every fill above. */
export const ON_LOOK = "#ffffff";
