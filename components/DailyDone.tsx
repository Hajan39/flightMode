import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, View as RNView, StyleSheet } from "react-native";

import { Text } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import type { GameDefinition } from "@/data/games";
import { useTranslation } from "@/hooks/useTranslation";
import { shareDaily } from "@/utils/shareDaily";

interface Props {
  day: number;
  game: GameDefinition;
  score: number;
}

/** Shown instead of a daily game that has been finished: one try a day. */
export default function DailyDone({ day, game, score }: Props) {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const router = useRouter();
  const name = t(game.titleKey);

  return (
    <RNView style={styles.root}>
      <Ionicons color={theme.tint} name="checkmark-circle" size={72} />
      <Text accessibilityRole="header" style={styles.title}>
        {t("dailyDone", { score })}
      </Text>
      <Text style={[styles.hint, { color: theme.mutedText }]}>
        {t("dailyTomorrow")}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          shareDaily(t("dailyShareText", { game: name, number: day, score }))
        }
        style={[
          styles.button,
          { backgroundColor: theme.tint, borderColor: theme.tint },
        ]}
      >
        <Ionicons color={theme.onTint} name="share-social-outline" size={18} />
        <Text style={[styles.buttonText, { color: theme.onTint }]}>
          {t("dailyShare")}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.replace({ params: { id: game.id }, pathname: "/game/[id]" })
        }
        style={[
          styles.button,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <Ionicons color={theme.text} name="game-controller-outline" size={18} />
        <Text style={styles.buttonText}>{t("dailyPlayFree")}</Text>
      </Pressable>
    </RNView>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    alignSelf: "stretch",
    borderRadius: Radius.button,
    borderWidth: 1,
    flexDirection: "row",
    gap: Spacing.sm,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
  },
  buttonText: { ...TextStyle.buttonSecondary, textAlign: "center" },
  hint: {
    fontSize: FontSize.md,
    marginBottom: Spacing.lg,
    textAlign: "center",
  },
  root: {
    alignItems: "center",
    alignSelf: "center",
    flex: 1,
    gap: Spacing.md,
    justifyContent: "center",
    maxWidth: 420,
    padding: Spacing.xl,
    width: "100%",
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
});
