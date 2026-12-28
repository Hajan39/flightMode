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
  /** Picture of the game: the emoji in the middle is also on its tile. */
  art: readonly [left: string, main: string, right: string];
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
  left: string,
  main: string,
  right: string
): GameLook {
  return { ...LOOKS[color], art: [left, main, right] };
}

export const GAME_LOOKS = {
  "air-traffic-control": look("sky", "📡", "🗼", "🛩️"),
  "box-breaker": look("orange", "💣", "🧱", "⚪"),
  "cabin-call": look("teal", "🥤", "🛎️", "🧳"),
  "cabin-lights": look("indigo", "🌙", "💡", "✨"),
  "cargo-blocks": look("amber", "🟦", "🧩", "🟥"),
  "cargo-catch": look("green", "💣", "📦", "🧺"),
  "category-blitz": look("plum", "⏱️", "🗣️", "💬"),
  checkers: look("blue", "⚪", "🏁", "👑"),
  chess: look("violet", "♟️", "👑", "🏰"),
  "color-clash": look("pink", "🔴", "🎨", "🔵"),
  "cross-air-radar": look("teal", "✈️", "📡", "💥"),
  "cross-code-breaker": look("indigo", "🔢", "🔐", "🔑"),
  "cross-liars-dice": look("crimson", "🤥", "🎲", "🤫"),
  darts: look("crimson", "🏹", "🎯", "⭐"),
  "duel-connect4": look("blue", "🔴", "🟡", "🔴"),
  "duel-dice": look("green", "⚡", "🎲", "🏆"),
  "duel-emoji-find": look("orange", "😎", "🔎", "🤩"),
  "duel-hangman": look("sky", "🔤", "✏️", "❓"),
  "duel-tictactoe": look("violet", "⭕", "❌", "⭕"),
  "emoji-story": look("pink", "🐉", "📖", "🚀"),
  "flight-path": look("blue", "🛫", "🗺️", "🛬"),
  "higher-lower": look("teal", "⬇️", "🔮", "⬆️"),
  mahjong: look("pine", "🎋", "🀄", "🌸"),
  "map-pin": look("sky", "🗽", "📍", "🗼"),
  "maze-muncher": look("indigo", "👻", "🟡", "🍒"),
  memory: look("plum", "🌴", "🃏", "🌴"),
  minesweeper: look("amber", "🚩", "💣", "🚩"),
  "mini-golf": look("green", "🏌️", "⛳", "🌵"),
  nonogram: look("violet", "⬛", "🖼️", "⬜"),
  "number-guess": look("orange", "⬇️", "🔢", "⬆️"),
  "odd-one-out": look("teal", "🐧", "🦩", "🐧"),
  pool: look("pine", "🔵", "🎱", "🔴"),
  quiz: look("indigo", "🌍", "❓", "🧠"),
  reaction: look("crimson", "👆", "⚡", "⏱️"),
  "runway-jam": look("sky", "🚚", "🛫", "🚌"),
  "runway-landing": look("orange", "🌤️", "🛬", "🎯"),
  "seat-neighbor": look("pink", "💺", "🤝", "💬"),
  "simon-says": look("violet", "🟢", "🧠", "🔴"),
  "sky-defense": look("crimson", "🎈", "🛡️", "🚀"),
  "sky-match": look("pink", "☀️", "💎", "☁️"),
  "sky-math": look("blue", "➕", "🧮", "✖️"),
  "sliding-puzzle": look("teal", "7️⃣", "🧩", "8️⃣"),
  snake: look("pine", "🍎", "🐍", "🍎"),
  solitaire: look("green", "♥️", "🃏", "♠️"),
  "split-duel": look("orange", "👈", "⚔️", "👉"),
  "stack-sort": look("plum", "🟥", "📚", "🟦"),
  sudoku: look("blue", "9️⃣", "✍️", "3️⃣"),
  "sun-moon": look("amber", "☀️", "🌗", "🌙"),
  "tilt-balance": look("sky", "🌪️", "⚖️", "🔵"),
  "twenty-forty-eight": look("orange", "2️⃣", "🔢", "4️⃣"),
  "whack-mole": look("green", "🔨", "🐹", "🕳️"),
  "word-guess": look("pine", "🟩", "🔤", "🟨"),
  "word-scramble": look("plum", "🅰️", "🔀", "🅱️"),
  "word-search": look("violet", "🔤", "🔍", "📝"),
} as const satisfies Record<string, GameLook>;

const NO_GAME = look("blue", "☁️", "🎮", "⭐");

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
