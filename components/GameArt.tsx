import { View as RNView, StyleSheet, Text } from "react-native";

import type { GameLook } from "@/constants/GameLooks";

/** Three white tiles with the emoji of a game, the middle one in front. */
export default function GameArt({ look }: { look: GameLook }) {
  const [left, main, right] = look.art;
  return (
    <RNView style={styles.row}>
      <RNView style={[styles.tile, styles.left, { borderColor: look.soft }]}>
        <Text allowFontScaling={false} style={styles.side}>
          {left}
        </Text>
      </RNView>
      <RNView style={[styles.tile, styles.right, { borderColor: look.soft }]}>
        <Text allowFontScaling={false} style={styles.side}>
          {right}
        </Text>
      </RNView>
      <RNView style={[styles.tile, styles.middle, { borderColor: look.soft }]}>
        <Text allowFontScaling={false} style={styles.main}>
          {main}
        </Text>
      </RNView>
    </RNView>
  );
}

const styles = StyleSheet.create({
  left: { left: 0, position: "absolute", transform: [{ rotate: "-10deg" }] },
  main: { fontSize: 44, lineHeight: 56 },
  middle: { borderRadius: 24, height: 84, width: 84 },
  right: { position: "absolute", right: 0, transform: [{ rotate: "10deg" }] },
  row: {
    alignItems: "center",
    height: 92,
    justifyContent: "center",
    width: 196,
  },
  side: { fontSize: 28, lineHeight: 36 },
  tile: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderBottomWidth: 5,
    borderRadius: 18,
    height: 62,
    justifyContent: "center",
    width: 62,
  },
});
