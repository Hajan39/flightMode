import { View as RNView, StyleSheet } from "react-native";

const SIZE = 26;

/** A thrown dart seen from behind; its point is in the middle. */
export default function Dart({ color }: { color: string }) {
  return (
    <RNView style={styles.dart}>
      <RNView style={styles.shadow} />
      {["45deg", "-45deg"].map((rotate) => (
        <RNView
          key={rotate}
          style={[
            styles.flight,
            { backgroundColor: color, transform: [{ rotate }] },
          ]}
        />
      ))}
      <RNView style={styles.shaft} />
    </RNView>
  );
}

export const DART_SIZE = SIZE;

const styles = StyleSheet.create({
  dart: {
    alignItems: "center",
    height: SIZE,
    justifyContent: "center",
    width: SIZE,
  },
  flight: {
    borderColor: "#ffffff",
    borderRadius: 4,
    borderWidth: 1.5,
    height: 8,
    position: "absolute",
    width: SIZE,
  },
  shadow: {
    backgroundColor: "rgba(0,0,0,0.35)",
    borderRadius: SIZE / 2,
    height: SIZE * 0.8,
    left: 6,
    position: "absolute",
    top: 8,
    width: SIZE * 0.8,
  },
  shaft: {
    backgroundColor: "#22222a",
    borderColor: "#ffffff",
    borderRadius: 4,
    borderWidth: 1.5,
    height: 8,
    width: 8,
  },
});
