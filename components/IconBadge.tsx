import { Ionicons } from "@expo/vector-icons";
import { View as RNView, StyleSheet, Text } from "react-native";

import { type ColorLook, ON_LOOK } from "@/constants/GameLooks";

interface Props {
  emoji?: string;
  /** Ionicons glyph, used when there is no `emoji`. */
  icon?: string;
  look: ColorLook;
  size?: number;
}

/** Coloured rounded square with a white icon or an emoji. Decorative. */
export default function IconBadge({ emoji, icon, look, size = 44 }: Props) {
  return (
    <RNView
      accessibilityElementsHidden
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.badge,
        {
          backgroundColor: look.color,
          borderBottomColor: look.edge,
          borderBottomWidth: Math.max(2, Math.round(size / 16)),
          borderRadius: Math.round(size * 0.3),
          height: size,
          width: size,
        },
      ]}
    >
      {emoji ? (
        <Text
          allowFontScaling={false}
          style={{
            fontSize: Math.round(size * 0.52),
            lineHeight: Math.round(size * 0.68),
          }}
        >
          {emoji}
        </Text>
      ) : (
        <Ionicons
          color={ON_LOOK}
          name={icon as never}
          size={Math.round(size * 0.52)}
        />
      )}
    </RNView>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: "center", justifyContent: "center" },
});
