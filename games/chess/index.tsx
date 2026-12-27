import { FontAwesome5 } from "@expo/vector-icons";
import { View as RNView, StyleSheet } from "react-native";

import BoardMatch, { type BoardRules } from "@/components/versus/BoardMatch";
import { GAME_LOOKS } from "@/constants/GameLooks";
import { useTranslation } from "@/hooks/useTranslation";
import type { TranslationKey } from "@/i18n/translations";

import {
  BISHOP,
  type ChessEnd,
  type ChessMove,
  type ChessState,
  chessBot,
  chessEnd,
  chessMoves,
  inCheck,
  KING,
  KNIGHT,
  kingSquare,
  newChess,
  playChess,
  QUEEN,
} from "./logic";

const ICONS = [
  "",
  "chess-pawn",
  "chess-knight",
  "chess-bishop",
  "chess-rook",
  "chess-queen",
  "chess-king",
] as const;
const NAMES = [
  "chPawn",
  "chPawn",
  "chKnight",
  "chBishop",
  "chRook",
  "chQueen",
  "chKing",
] as const;
const END_KEYS: Record<ChessEnd, TranslationKey> = {
  checkmate: "chMate",
  fifty: "chFifty",
  material: "chMaterial",
  repeat: "chRepeat",
  stalemate: "chStalemate",
};

/** The glyph twice: a dark copy just below gives the piece its height. */
function Piece({ piece, size }: { piece: number; size: number }) {
  const white = piece > 0;
  const kind = Math.abs(piece);
  const glyph = size * (kind === BISHOP ? 0.68 : 0.72);
  return (
    <RNView>
      <FontAwesome5
        color={white ? "#5a4690" : "#0d0818"}
        name={ICONS[kind]}
        size={glyph}
        solid
        style={[styles.base, { top: size * 0.06 }]}
      />
      <FontAwesome5
        color={white ? "#fffdf7" : "#2d2445"}
        name={ICONS[kind]}
        size={glyph}
        solid
        style={white ? styles.white : styles.black}
      />
    </RNView>
  );
}

function Art() {
  return (
    <RNView style={styles.art}>
      <Piece piece={-KNIGHT} size={84} />
      <Piece piece={KING} size={124} />
      <Piece piece={-QUEEN} size={84} />
    </RNView>
  );
}

export default function ChessGame() {
  const { t } = useTranslation();
  const sideName = (white: boolean) => t(white ? "vsWhite" : "vsBlack");

  const rules: BoardRules<ChessState, ChessMove> = {
    alert: (s) => (inCheck(s) ? kingSquare(s.board, s.turn) : -1),
    bot: chessBot,
    choiceLabel: (m) => t(NAMES[m.promotion ?? 0]),
    end: (history) => {
      const end = chessEnd(history);
      if (!end) {
        return null;
      }
      // The side to move has been mated.
      const loser = history.at(-1)?.turn === 1 ? 0 : 1;
      return {
        subtitle: t(END_KEYS[end]),
        winner: end === "checkmate" ? ((1 - loser) as 0 | 1) : null,
      };
    },
    moves: chessMoves,
    newGame: newChess,
    note: (s) => (inCheck(s) ? t("chCheck") : ""),
    pieceLabel: (s, sq) => {
      const piece = s.board[sq];
      return piece === 0
        ? ""
        : `${t(NAMES[Math.abs(piece)])}, ${sideName(piece > 0)}`;
    },
    play: playChess,
    renderChoice: (s, m, size) => (
      <Piece piece={(m.promotion ?? 0) * s.turn} size={size} />
    ),
    renderPiece: (s, sq, size) =>
      s.board[sq] === 0 ? null : <Piece piece={s.board[sq]} size={size} />,
    side: (s) => (s.turn === 1 ? 0 : 1),
    sideName: (seat) => sideName(seat === 0),
  };

  return (
    <BoardMatch
      art={<Art />}
      darkSquare="#8b6bd0"
      description={t("gameChessDescription")}
      gameId="chess"
      look={GAME_LOOKS.chess}
      rules={rules}
      title={t("gameChessName")}
    />
  );
}

const styles = StyleSheet.create({
  art: { alignItems: "flex-end", flexDirection: "row" },
  base: { left: 0, position: "absolute" },
  black: {
    textShadowColor: "rgba(255,255,255,0.55)",
    textShadowOffset: { height: 0, width: 0 },
    textShadowRadius: 2,
  },
  white: {
    textShadowColor: "#000000",
    textShadowOffset: { height: 0, width: 0 },
    textShadowRadius: 3,
  },
});
