import { FontAwesome5 } from "@expo/vector-icons";
import { StyleSheet } from "react-native";

import BoardMatch, { type BoardRules } from "@/components/versus/BoardMatch";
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
  kingSquare,
  newChess,
  playChess,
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

function Piece({ piece, size }: { piece: number; size: number }) {
  const white = piece > 0;
  return (
    <FontAwesome5
      color={white ? "#ffffff" : "#1b1b1f"}
      name={ICONS[Math.abs(piece)]}
      size={size * (Math.abs(piece) === BISHOP ? 0.66 : 0.68)}
      solid
      style={white ? styles.white : styles.black}
    />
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
      description={t("gameChessDescription")}
      gameId="chess"
      rules={rules}
      title={t("gameChessName")}
    />
  );
}

const styles = StyleSheet.create({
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
