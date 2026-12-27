import { View as RNView, StyleSheet } from "react-native";

import { Text } from "@/components/Themed";
import { FontWeight } from "@/constants/Typography";

/** Ball 0 is white, then the usual colours of 1–9 (9 is striped). */
const BALL_COLORS = [
  "#fffdf5",
  "#f7c62f",
  "#2a62d8",
  "#e03a3a",
  "#7c4bc0",
  "#f0832a",
  "#17875a",
  "#96283a",
  "#26262c",
  "#f7c62f",
];
const STRIPED = 9;

/** A pool ball seen from above: shadow, colour, shine and number. */
export default function Ball({ n, size }: { n: number; size: number }) {
  const striped = n === STRIPED;
  const round = { borderRadius: size / 2, height: size, width: size };
  return (
    <RNView style={round}>
      <RNView
        style={[round, styles.shadow, { left: size * 0.08, top: size * 0.14 }]}
      />
      <RNView
        style={[
          round,
          styles.ball,
          { backgroundColor: striped ? BALL_COLORS[0] : BALL_COLORS[n] },
        ]}
      >
        {striped ? (
          <RNView
            style={[
              styles.stripe,
              {
                backgroundColor: BALL_COLORS[n],
                height: size * 0.62,
                top: size * 0.19,
              },
            ]}
          />
        ) : null}
        {n > 0 ? (
          <RNView
            style={[
              styles.spot,
              {
                borderRadius: size * 0.31,
                height: size * 0.62,
                width: size * 0.62,
              },
            ]}
          >
            <Text
              allowFontScaling={false}
              style={[
                styles.number,
                { fontSize: size * 0.48, lineHeight: size * 0.6 },
              ]}
            >
              {n}
            </Text>
          </RNView>
        ) : null}
        <RNView
          style={[
            styles.shine,
            {
              borderRadius: size * 0.12,
              height: size * 0.18,
              left: size * 0.16,
              top: size * 0.12,
              width: size * 0.26,
            },
          ]}
        />
      </RNView>
    </RNView>
  );
}

const styles = StyleSheet.create({
  ball: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  number: {
    color: "#1b1b1f",
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
  shadow: { backgroundColor: "rgba(0,0,0,0.32)", position: "absolute" },
  shine: {
    backgroundColor: "rgba(255,255,255,0.75)",
    position: "absolute",
    transform: [{ rotate: "-35deg" }],
  },
  spot: {
    alignItems: "center",
    backgroundColor: "#fffdf5",
    justifyContent: "center",
  },
  stripe: { left: 0, position: "absolute", right: 0 },
});
