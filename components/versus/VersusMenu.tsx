import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import {
  Pressable,
  View as RNView,
  ScrollView,
  StyleSheet,
} from "react-native";

import GameHero from "@/components/GameHero";
import { Text } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { type GameLook, LEVEL_LOOKS, ON_LOOK } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { TextStyle } from "@/constants/Typography";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import type { BotLevel } from "@/utils/boardSearch";

/** Who sits in seat 1: the computer (with its level) or a second person. */
export type Opponent = BotLevel | "friend";

interface Props {
  /** Picture of the game on the start card, about 120 points tall. */
  art: ReactNode;
  /** Extra start buttons, e.g. a solo mode (use `VersusButton`). */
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
          <VersusButton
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
      <VersusButton
        icon="people"
        label={t("vsTwoPlayers")}
        look={look}
        onPress={() => onStart("friend")}
      />
    </ScrollView>
  );
}

export function VersusButton({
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
  look: Pick<GameLook, "color" | "edge">;
  onPress: () => void;
  /** 1–3 filled stars above the label. */
  stars?: number;
}) {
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
        { backgroundColor: look.color, borderBottomColor: look.edge },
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
  // The button sinks onto its lower edge.
  pressed: { borderBottomWidth: 1, marginTop: 3 },
  row: { alignSelf: "stretch", flexDirection: "row", gap: Spacing.sm },
  section: { ...TextStyle.statLabel, marginTop: Spacing.sm },
  stars: { flexDirection: "row", gap: 2 },
});
