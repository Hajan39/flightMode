import { FontAwesome5 } from "@expo/vector-icons";
import { View as RNView, StyleSheet } from "react-native";

import BoardMatch, { type BoardRules } from "@/components/versus/BoardMatch";
import { GAME_LOOKS } from "@/constants/GameLooks";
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

/** A thick disc: the lower edge, the top and a ring pressed into it. */
function Piece({ piece, size }: { piece: number; size: number }) {
  const white = piece > 0;
  const d = size * 0.78;
  const ring = d * 0.66;
  const round = { borderRadius: d / 2, height: d, width: d };
  return (
    <RNView style={{ height: d * 1.1, width: d }}>
      <RNView
        style={[
          round,
          styles.edge,
          { backgroundColor: white ? "#b3a27e" : "#08080c", top: d * 0.1 },
        ]}
      />
      <RNView
        style={[
          round,
          styles.center,
          { backgroundColor: white ? "#fffaf0" : "#34343f" },
        ]}
      >
        <RNView
          style={[
            styles.center,
            {
              borderColor: white ? "#dccfb2" : "#565666",
              borderRadius: ring / 2,
              borderWidth: Math.max(1.5, d * 0.06),
              height: ring,
              width: ring,
            },
          ]}
        >
          {Math.abs(piece) === QUEEN ? (
            <FontAwesome5
              color={white ? "#b45309" : "#f7c948"}
              name="crown"
              size={d * 0.36}
              solid
            />
          ) : null}
        </RNView>
      </RNView>
    </RNView>
  );
}

function Art() {
  return (
    <RNView style={styles.art}>
      <Piece piece={-1} size={92} />
      <Piece piece={QUEEN} size={132} />
      <Piece piece={-1} size={92} />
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
      art={<Art />}
      darkSquare="#4a90d0"
      description={t("gameCheckersDescription")}
      gameId="checkers"
      look={GAME_LOOKS.checkers}
      rules={rules}
      title={t("gameCheckersName")}
    />
  );
}

const styles = StyleSheet.create({
  art: { alignItems: "center", flexDirection: "row", gap: 4 },
  center: { alignItems: "center", justifyContent: "center" },
  edge: { position: "absolute" },
});
