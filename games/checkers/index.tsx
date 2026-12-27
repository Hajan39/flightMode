import { FontAwesome5 } from "@expo/vector-icons";
import { View as RNView } from "react-native";

import BoardMatch, { type BoardRules } from "@/components/versus/BoardMatch";
import { useTranslation } from "@/hooks/useTranslation";

import {
  type CheckersMove,
  type CheckersState,
  checkersBot,
  checkersMoves,
  checkersWinner,
  newCheckers,
  playCheckers,
  QUEEN,
} from "./logic";

function Piece({ piece, size }: { piece: number; size: number }) {
  const white = piece > 0;
  const width = size * 0.78;
  return (
    <RNView
      style={{
        alignItems: "center",
        backgroundColor: white ? "#fdf8ee" : "#2a2a30",
        borderColor: white ? "#9b8a6a" : "#000000",
        borderRadius: width / 2,
        borderWidth: Math.max(2, size * 0.06),
        height: width,
        justifyContent: "center",
        width,
      }}
    >
      {Math.abs(piece) === QUEEN ? (
        <FontAwesome5
          color={white ? "#a8610a" : "#f7c948"}
          name="crown"
          size={size * 0.34}
          solid
        />
      ) : null}
    </RNView>
  );
}

export default function CheckersGame() {
  const { t } = useTranslation();
  const sideName = (white: boolean) => t(white ? "vsWhite" : "vsBlack");

  const rules: BoardRules<CheckersState, CheckersMove> = {
    bot: checkersBot,
    end: (history) => {
      const winner = checkersWinner(history.at(-1) as CheckersState);
      if (winner === null) {
        return null;
      }
      return winner === 0
        ? { subtitle: t("ckQuiet"), winner: null }
        : { winner: winner === 1 ? 0 : 1 };
    },
    moves: checkersMoves,
    newGame: newCheckers,
    note: (_s, moves) =>
      moves[0]?.captured === undefined ? "" : t("ckMustCapture"),
    pieceLabel: (s, sq) => {
      const piece = s.board[sq];
      return piece === 0
        ? ""
        : `${t(Math.abs(piece) === QUEEN ? "chQueen" : "ckMan")}, ${sideName(piece > 0)}`;
    },
    play: playCheckers,
    renderPiece: (s, sq, size) =>
      s.board[sq] === 0 ? null : <Piece piece={s.board[sq]} size={size} />,
    side: (s) => (s.turn === 1 ? 0 : 1),
    sideName: (seat) => sideName(seat === 0),
  };

  return (
    <BoardMatch
      description={t("gameCheckersDescription")}
      gameId="checkers"
      rules={rules}
      title={t("gameCheckersName")}
    />
  );
}
