import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { View as RNView, StyleSheet } from "react-native";

import { type ColorLook, ON_LOOK } from "@/constants/GameLooks";
import type { PictureName } from "@/constants/Pictures";

interface Props {
  /** Ionicons glyph, used when there is no `picture`. */
  icon?: string;
  look: ColorLook;
  picture?: PictureName;
  size?: number;
}

/** Coloured rounded square with a white icon. Decorative. */
export default function IconBadge({ icon, look, picture, size = 44 }: Props) {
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
      {picture ? (
        <MaterialCommunityIcons
          color={ON_LOOK}
          name={picture}
          size={Math.round(size * 0.62)}
        />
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
