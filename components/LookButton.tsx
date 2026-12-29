import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, View as RNView, StyleSheet } from "react-native";

import { Text } from "@/components/Themed";
import { type ColorLook, ON_LOOK } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { TextStyle } from "@/constants/Typography";
import { useGameLook } from "@/hooks/useGameLook";
import { useHaptic } from "@/hooks/useHaptic";

/** Big coloured button that sinks onto its lower edge. */
export default function LookButton({
  accessibilityLabel,
  grow,
  icon,
  label,
  look,
  onPress,
  stars = 0,
}: {
  accessibilityLabel?: string;
  /** Shares a row equally with its neighbours. */
  grow?: boolean;
  icon?: ComponentProps<typeof Ionicons>["name"];
  label: string;
  /** Colours; those of the game on the screen without it. */
  look?: Pick<ColorLook, "color" | "edge">;
  onPress: () => void;
  /** 1–3 filled stars above the label. */
  stars?: number;
}) {
  const haptic = useHaptic();
  const gameColors = useGameLook();
  const colors = look ?? gameColors;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        grow && styles.grow,
        { backgroundColor: colors.color, borderBottomColor: colors.edge },
        pressed && styles.pressed,
      ]}
    >
      {stars > 0 ? (
        <RNView style={styles.stars}>
          {[1, 2, 3].map((n) => (
            <Ionicons
              color={ON_LOOK}
              key={n}
              name={n <= stars ? "star" : "star-outline"}
              size={14}
            />
          ))}
        </RNView>
      ) : null}
      <RNView style={styles.labelRow}>
        {icon ? <Ionicons color={ON_LOOK} name={icon} size={20} /> : null}
        <Text adjustsFontSizeToFit numberOfLines={1} style={styles.buttonText}>
          {label}
        </Text>
      </RNView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    alignSelf: "stretch",
    borderBottomWidth: 4,
    borderRadius: Radius.panel,
    gap: Spacing.xs,
    justifyContent: "center",
    minHeight: 56,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  buttonText: {
    ...TextStyle.buttonSecondary,
    color: ON_LOOK,
    flexShrink: 1,
    textAlign: "center",
  },
  grow: { alignSelf: "auto", flex: 1 },
  labelRow: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  // The button sinks onto its lower edge.
  pressed: { borderBottomWidth: 1, marginTop: 3 },
  stars: { flexDirection: "row", gap: 2 },
});
