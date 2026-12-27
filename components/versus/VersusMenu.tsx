import type { ReactNode } from "react";
import {
  Pressable,
  View as RNView,
  ScrollView,
  StyleSheet,
} from "react-native";

import { Text } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import type { BotLevel } from "@/utils/boardSearch";

/** Who sits in seat 1: the computer (with its level) or a second person. */
export type Opponent = BotLevel | "friend";

interface Props {
  /** Extra start buttons, e.g. a solo mode (use `VersusButton`). */
  children?: ReactNode;
  description: string;
  onStart: (opponent: Opponent) => void;
  title: string;
}

/** Start screen of the games for one (against the computer) or two. */
export default function VersusMenu({
  children,
  description,
  onStart,
  title,
}: Props) {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const levels: readonly [BotLevel, string][] = [
    ["easy", t("difficultyEasy")],
    ["medium", t("difficultyMedium")],
    ["hard", t("difficultyHard")],
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.menu}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>{title}</Text>
      <Text style={[styles.desc, { color: theme.mutedText }]}>
        {description}
      </Text>
      {children}
      <Text style={[styles.section, { color: theme.mutedText }]}>
        {t("vsAgainstComputer")}
      </Text>
      <RNView style={styles.row}>
        {levels.map(([level, label]) => (
          <VersusButton
            accessibilityLabel={`${t("vsAgainstComputer")}: ${label}`}
            grow
            key={level}
            label={label}
            onPress={() => onStart(level)}
          />
        ))}
      </RNView>
      <Text style={[styles.section, { color: theme.mutedText }]}>
        {t("vsOnePhone")}
      </Text>
      <VersusButton
        label={t("vsTwoPlayers")}
        onPress={() => onStart("friend")}
      />
    </ScrollView>
  );
}

export function VersusButton({
  accessibilityLabel,
  grow,
  label,
  onPress,
}: {
  accessibilityLabel?: string;
  /** Shares a row equally with its neighbours. */
  grow?: boolean;
  label: string;
  onPress: () => void;
}) {
  const theme = Colors[useColorScheme()];
  const haptic = useHaptic();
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
        { backgroundColor: theme.tint, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[styles.buttonText, { color: theme.onTint }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    alignSelf: "stretch",
    borderRadius: Radius.button,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  buttonText: { ...TextStyle.buttonSecondary, textAlign: "center" },
  desc: { ...TextStyle.hint, lineHeight: 20, textAlign: "center" },
  grow: { alignSelf: "auto", flex: 1 },
  menu: {
    alignItems: "center",
    alignSelf: "center",
    flexGrow: 1,
    gap: Spacing.md,
    justifyContent: "center",
    maxWidth: 480,
    padding: Spacing.xl,
    width: "100%",
  },
  row: { alignSelf: "stretch", flexDirection: "row", gap: Spacing.sm },
  section: { ...TextStyle.statLabel, marginTop: Spacing.sm },
  title: {
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
});
