import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  View as RNView,
  ScrollView,
  StyleSheet,
} from "react-native";
import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameControls from "@/components/GameControls";
import LookButton from "@/components/LookButton";
import { TurnBanner } from "@/components/multiplayer";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import type { GameLook } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight } from "@/constants/Typography";
import { useGameDimensions } from "@/hooks/useGameDimensions";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import type { TranslationKey } from "@/i18n/translations";
import { useSavedMatchStore } from "@/store/useSavedMatchStore";
import type { BotLevel } from "@/utils/boardSearch";
import { replayMoves, type SavedMove } from "@/utils/savedMatch";
import { useVersus } from "./useVersus";
import VersusMenu, { type Opponent } from "./VersusMenu";
import VersusResult from "./VersusResult";

/** Pause before the computer moves, so the last move can be seen. */
const BOT_DELAY_MS = 450;
/** Frame around the squares. */
const FRAME = 8;
const SELECTED = "#f7c948";
const LAST_MOVE_LIGHT = "#f6e59c";
const LAST_MOVE_DARK = "#d9bd57";
const ALERT = "rgba(214,48,49,0.75)";

const OPPONENT_KEYS: Record<Opponent, TranslationKey> = {
  easy: "difficultyEasy",
  friend: "vsTwoPlayers",
  hard: "difficultyHard",
  medium: "difficultyMedium",
};

export interface BoardMove {
  from: number;
  to: number;
}

export interface BoardEnd {
  /** Why the game ended, e.g. "Checkmate". */
  subtitle?: string;
  winner: 0 | 1 | null;
}

/** Rules of a game on an 8×8 board, squares 0 = a8 … 63 = h1. */
export interface BoardRules<S, M extends BoardMove> {
  /** Square shown in red (a king in check), or -1. */
  alert?: (state: S) => number;
  bot: (state: S, level: BotLevel) => M | null;
  choiceLabel?: (move: M) => string;
  end: (history: readonly S[]) => BoardEnd | null;
  moves: (state: S) => M[];
  newGame: () => S;
  /** Short note for the player on turn (check, must capture), or "". */
  note: (state: S, moves: M[]) => string;
  pieceLabel: (state: S, square: number) => string;
  play: (state: S, move: M) => S;
  /** Picture of a choice when two moves share their squares (promotion). */
  renderChoice?: (state: S, move: M, size: number) => ReactNode;
  renderPiece: (state: S, square: number, size: number) => ReactNode;
  side: (state: S) => 0 | 1;
  /** Label of the side of a seat, e.g. "White". */
  sideName: (seat: 0 | 1) => string;
}

interface Props<S, M extends BoardMove> {
  /** Picture for the start card. */
  art: ReactNode;
  /** Dark squares; the light ones and the frame come from `look`. */
  darkSquare: string;
  description: string;
  gameId: string;
  look: GameLook;
  rules: BoardRules<S, M>;
  title: string;
}

const squareName = (sq: number) =>
  `${"abcdefgh"[sq % 8]}${8 - Math.floor(sq / 8)}`;

/** Complete screen of a two-player board game: menu, board, undo, result. */
export default function BoardMatch<S, M extends BoardMove>({
  art,
  darkSquare,
  description,
  gameId,
  look,
  rules,
  title,
}: Props<S, M>) {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const haptic = useHaptic();
  const { height, width } = useGameDimensions();
  const versus = useVersus(gameId);
  const { begin, bot, opponent, outcome, players, turnLabel } = versus;

  const [history, setHistory] = useState<readonly S[]>(() => [rules.newGame()]);
  const [trail, setTrail] = useState<readonly M[]>([]);
  const [selected, setSelected] = useState(-1);
  const [choices, setChoices] = useState<M[]>([]);

  const state = history.at(-1) as S;
  const seat = rules.side(state);
  const moves = outcome ? [] : rules.moves(state);
  const botsTurn = bot !== null && seat === 1 && outcome === null;

  const saved = useSavedMatchStore((s) => s.matches[gameId]);
  const { clearMatch, saveMatch } = useSavedMatchStore.getState();

  // The saved game is replaced by the first move of a new one, not before.
  const start = (next: typeof opponent) => {
    setHistory([rules.newGame()]);
    setTrail([]);
    setSelected(-1);
    setChoices([]);
    begin(next);
  };

  const resume = () => {
    const game = replayMoves(rules, saved.moves);
    const now = game.history.at(-1) as S;
    const lastMove = game.trail.at(-1);
    // In the middle of a multiple capture the piece is still selected.
    const goesOn =
      lastMove !== undefined &&
      rules.side(game.history.at(-2) as S) === rules.side(now) &&
      !(saved.opponent !== "friend" && rules.side(now) === 1);
    setHistory(game.history);
    setTrail(game.trail);
    setSelected(goesOn ? lastMove.to : -1);
    setChoices([]);
    begin(saved.opponent);
  };

  const keepMoves = (moved: readonly M[]) => {
    if (opponent === null || moved.length === 0) {
      clearMatch(gameId);
    } else {
      saveMatch(gameId, {
        moves: moved as unknown as SavedMove[],
        opponent,
      });
    }
  };

  const play = (move: M) => {
    const next = [...history, rules.play(state, move)];
    haptic.tap();
    setHistory(next);
    const moved = [...trail, move];
    setTrail(moved);
    setChoices([]);
    const now = next.at(-1) as S;
    // A piece that has to go on capturing stays selected.
    const goesOn = rules.side(now) === seat && !(bot && seat === 1);
    setSelected(goesOn ? move.to : -1);
    const end = rules.end(next);
    if (end) {
      clearMatch(gameId);
      versus.finish(end.winner, { subtitle: end.subtitle });
    } else {
      keepMoves(moved);
    }
  };

  const botMove = () => {
    const move = bot && rules.bot(state, bot);
    if (move) {
      play(move);
    }
  };
  const botRef = useRef(botMove);
  useEffect(() => {
    botRef.current = botMove;
  });
  // One timer per computer move: `plies` changes with every move and undo.
  const plies = history.length;
  useEffect(() => {
    if (!botsTurn || plies === 0) {
      return;
    }
    const timer = setTimeout(() => botRef.current(), BOT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [botsTurn, plies]);

  const tapSquare = (sq: number) => {
    if (botsTurn || outcome) {
      return;
    }
    setChoices([]);
    const chosen = moves.filter((m) => m.from === selected && m.to === sq);
    if (chosen.length === 1) {
      play(chosen[0]);
    } else if (chosen.length > 1) {
      setChoices(chosen);
    } else {
      const movable = moves.some((m) => m.from === sq);
      setSelected(movable && sq !== selected ? sq : -1);
    }
  };

  /** Back to this player's previous move (against the computer: both moves). */
  const undo = () => {
    let keep = history.length - 1;
    while (keep > 1 && bot && rules.side(history[keep - 1]) === 1) {
      keep -= 1;
    }
    haptic.tap();
    setHistory(history.slice(0, keep));
    setTrail(trail.slice(0, keep - 1));
    keepMoves(trail.slice(0, keep - 1));
    setSelected(-1);
    setChoices([]);
  };

  if (opponent === null) {
    return (
      <VersusMenu
        art={art}
        description={description}
        look={look}
        onStart={start}
        title={title}
      >
        {saved ? (
          <LookButton
            icon="play"
            label={[
              t("gameResume"),
              t(OPPONENT_KEYS[saved.opponent]),
              t("moves", { count: saved.moves.length }),
            ].join(" · ")}
            look={look}
            onPress={resume}
          />
        ) : null}
      </VersusMenu>
    );
  }

  const cell = Math.floor(
    (Math.min(width - 16, height - 250, 620) - 2 * FRAME) / 8
  );
  const targets = new Set(
    moves.filter((m) => m.from === selected).map((m) => m.to)
  );
  const last = trail.at(-1);
  const alert = rules.alert?.(state) ?? -1;
  const canUndo = history.length > 1 && !botsTurn && !outcome;

  const squareColor = (sq: number, dark: boolean) => {
    if (sq === selected) {
      return SELECTED;
    }
    if (sq === alert) {
      return ALERT;
    }
    if (last && (last.from === sq || last.to === sq)) {
      return dark ? LAST_MOVE_DARK : LAST_MOVE_LIGHT;
    }
    return "transparent";
  };

  return (
    <A11yOverlayScope>
      <View style={styles.screen}>
        <A11yOverlayContent style={styles.content}>
          <ScrollView
            bounces={false}
            contentContainerStyle={styles.root}
            showsVerticalScrollIndicator={false}
          >
            <RNView style={styles.topRow}>
              <TurnBanner
                compact
                label={`${turnLabel(seat)} · ${rules.sideName(seat)}`}
                player={players[seat]}
              />
              <GameControls onReset={() => start(opponent)} />
            </RNView>

            <RNView
              style={[
                styles.board,
                {
                  backgroundColor: look.edge,
                  borderColor: look.edge,
                  height: cell * 8 + 2 * FRAME,
                  width: cell * 8 + 2 * FRAME,
                },
              ]}
              testID="board"
            >
              {Array.from({ length: 64 }, (_, sq) => {
                const dark = (Math.floor(sq / 8) + (sq % 8)) % 2 === 1;
                const target = targets.has(sq);
                const label = rules.pieceLabel(state, sq);
                return (
                  <Pressable
                    accessibilityLabel={
                      label ? `${squareName(sq)}, ${label}` : squareName(sq)
                    }
                    accessibilityRole="button"
                    accessibilityState={{ selected: sq === selected }}
                    key={squareName(sq)}
                    onPress={() => tapSquare(sq)}
                    style={[
                      styles.center,
                      {
                        backgroundColor: dark ? darkSquare : look.soft,
                        height: cell,
                        width: cell,
                      },
                    ]}
                  >
                    <RNView
                      pointerEvents="none"
                      style={[
                        StyleSheet.absoluteFill,
                        styles.center,
                        { backgroundColor: squareColor(sq, dark) },
                      ]}
                    >
                      {sq % 8 === 0 ? (
                        <Text
                          allowFontScaling={false}
                          style={[
                            styles.rank,
                            { color: dark ? look.soft : look.edge },
                          ]}
                        >
                          {8 - Math.floor(sq / 8)}
                        </Text>
                      ) : null}
                      {sq >= 56 ? (
                        <Text
                          allowFontScaling={false}
                          style={[
                            styles.file,
                            { color: dark ? look.soft : look.edge },
                          ]}
                        >
                          {"abcdefgh"[sq % 8]}
                        </Text>
                      ) : null}
                      {rules.renderPiece(state, sq, cell)}
                      {target ? (
                        <RNView
                          style={[
                            styles.target,
                            label
                              ? {
                                  borderRadius: cell / 2,
                                  borderWidth: cell * 0.08,
                                  height: cell * 0.94,
                                  width: cell * 0.94,
                                }
                              : {
                                  backgroundColor: SELECTED,
                                  borderColor: "rgba(0,0,0,0.45)",
                                  borderRadius: cell / 2,
                                  borderWidth: 2,
                                  height: cell * 0.38,
                                  width: cell * 0.38,
                                },
                          ]}
                        />
                      ) : null}
                    </RNView>
                  </Pressable>
                );
              })}
            </RNView>

            {choices.length > 0 ? (
              <RNView style={styles.choices}>
                {choices.map((move, i) => (
                  <Pressable
                    accessibilityLabel={rules.choiceLabel?.(move)}
                    accessibilityRole="button"
                    key={rules.choiceLabel?.(move) ?? i}
                    onPress={() => play(move)}
                    style={[
                      styles.choice,
                      { backgroundColor: look.color, borderColor: look.edge },
                    ]}
                  >
                    {rules.renderChoice?.(state, move, 44)}
                  </Pressable>
                ))}
              </RNView>
            ) : (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.note, { color: theme.text }]}
              >
                {outcome ? "" : rules.note(state, moves)}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canUndo }}
              disabled={!canUndo}
              onPress={undo}
              style={[
                styles.undo,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                  opacity: canUndo ? 1 : 0.4,
                },
              ]}
            >
              <Ionicons color={theme.tint} name="arrow-undo" size={18} />
              <Text style={[styles.undoText, { color: theme.tint }]}>
                {t("solUndo")}
              </Text>
            </Pressable>
          </ScrollView>
        </A11yOverlayContent>
        <VersusResult
          look={look}
          onRematch={() => start(opponent)}
          versus={versus}
        />
      </View>
    </A11yOverlayScope>
  );
}

const styles = StyleSheet.create({
  board: {
    borderRadius: Radius.card,
    borderWidth: FRAME,
    boxShadow: "0px 6px 14px rgba(0,0,0,0.28)",
    flexDirection: "row",
    flexWrap: "wrap",
    overflow: "hidden",
  },
  center: { alignItems: "center", justifyContent: "center" },
  choice: {
    alignItems: "center",
    borderRadius: Radius.md,
    borderWidth: 2,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  choices: { flexDirection: "row", gap: Spacing.sm, minHeight: 56 },
  content: { flex: 1 },
  file: {
    bottom: 0,
    fontSize: 9,
    fontWeight: FontWeight.bold,
    position: "absolute",
    right: 2,
  },
  note: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    minHeight: 24,
    textAlign: "center",
  },
  rank: {
    fontSize: 9,
    fontWeight: FontWeight.bold,
    left: 2,
    position: "absolute",
    top: 0,
  },
  root: {
    alignItems: "center",
    flexGrow: 1,
    gap: Spacing.md,
    justifyContent: "center",
    padding: Spacing.sm,
  },
  screen: { flex: 1 },
  target: { borderColor: SELECTED, position: "absolute" },
  topRow: {
    alignItems: "center",
    alignSelf: "stretch",
    flexDirection: "row",
    gap: Spacing.sm,
  },
  undo: {
    alignItems: "center",
    borderRadius: Radius.button,
    borderWidth: 1,
    flexDirection: "row",
    gap: Spacing.sm,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: Spacing.xl,
  },
  undoText: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
});
