import type { ReactNode } from "react";
import { View as RNView, ScrollView, StyleSheet } from "react-native";

import GameHero from "@/components/GameHero";
import LookButton from "@/components/LookButton";
import { Text } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { type GameLook, LEVEL_LOOKS } from "@/constants/GameLooks";
import { Spacing } from "@/constants/Spacing";
import { TextStyle } from "@/constants/Typography";
import { useTranslation } from "@/hooks/useTranslation";
import type { BotLevel } from "@/utils/boardSearch";

/** Who sits in seat 1: the computer (with its level) or a second person. */
export type Opponent = BotLevel | "friend";

interface Props {
  /** Picture of the game on the start card, about 120 points tall. */
  art: ReactNode;
  /** Extra start buttons, e.g. a solo mode (use `LookButton`). */
  children?: ReactNode;
  description: string;
  look: GameLook;
  onStart: (opponent: Opponent) => void;
  title: string;
}

/** Start screen of the games for one (against the computer) or two. */
export default function VersusMenu({
  art,
  children,
  description,
  look,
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
      <GameHero art={art} description={description} look={look} title={title} />
      {children}
      <Text style={[styles.section, { color: theme.mutedText }]}>
        {t("vsAgainstComputer")}
      </Text>
      <RNView style={styles.row}>
        {levels.map(([level, label]) => (
          <LookButton
            accessibilityLabel={`${t("vsAgainstComputer")}: ${label}`}
            grow
            key={level}
            label={label}
            look={LEVEL_LOOKS[level]}
            onPress={() => onStart(level)}
            stars={LEVEL_LOOKS[level].stars}
          />
        ))}
      </RNView>
      <Text style={[styles.section, { color: theme.mutedText }]}>
        {t("vsOnePhone")}
      </Text>
      <LookButton
        icon="people"
        label={t("vsTwoPlayers")}
        look={look}
        onPress={() => onStart("friend")}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
});
