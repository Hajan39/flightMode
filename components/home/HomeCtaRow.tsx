import { Ionicons } from "@expo/vector-icons";
import { StyleSheet } from "react-native";

import AnimatedPressable from "@/components/AnimatedPressable";
import { homeStyles } from "@/components/home/HomeSection";
import IconBadge from "@/components/IconBadge";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import type { ColorLook } from "@/constants/GameLooks";

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  look: ColorLook;
  onPress: () => void;
}

/** Full-width bordered CTA under the flight card (preflight, checklist). */
export default function HomeCtaRow({ icon, label, look, onPress }: Props) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];

  return (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.cta,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <IconBadge icon={icon} look={look} size={36} />
      <Text style={styles.ctaText}>{label}</Text>
      <View style={[homeStyles.iconCircle, { backgroundColor: theme.surface }]}>
        <Ionicons color={theme.mutedText} name="chevron-forward" size={14} />
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  cta: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  ctaText: { flex: 1, fontSize: 14, fontWeight: "600" },
});
