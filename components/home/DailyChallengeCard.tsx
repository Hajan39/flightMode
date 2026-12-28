import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet } from "react-native";

import AnimatedPressable from "@/components/AnimatedPressable";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Shadow, Spacing } from "@/constants/Spacing";
import type { GameDefinition } from "@/data/games";
import { useTranslation } from "@/hooks/useTranslation";
import { useDailyStore } from "@/store/useDailyStore";
import { shareDaily } from "@/utils/shareDaily";

interface Props {
  /** Number of today's daily game. */
  day: number;
  game: GameDefinition;
  onPress: () => void;
}

/** Today's challenge card with the tint accent bar. */
export default function DailyChallengeCard({ day, game, onPress }: Props) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t } = useTranslation();
  const score = useDailyStore((s) => s.results[String(day)]);

  const started = useDailyStore((s) => s.attempt?.day === day);

  const share = () => {
    shareDaily(
      t("dailyShareText", {
        game: t(game.titleKey),
        number: day,
        score: score ?? 0,
      })
    );
  };

  return (
    <>
      <AnimatedPressable
        onPress={onPress}
        style={[
          styles.card,
          { backgroundColor: theme.accentSoft, borderColor: theme.tint },
          Shadow.card,
        ]}
      >
        <View
          darkColor="transparent"
          lightColor="transparent"
          style={[styles.accent, { backgroundColor: theme.tint }]}
        />
        <View
          darkColor="transparent"
          lightColor="transparent"
          style={styles.body}
        >
          <View
            darkColor="transparent"
            lightColor="transparent"
            style={styles.top}
          >
            <Ionicons color={theme.tint} name={game.icon as never} size={22} />
            <Text style={styles.title}>{t(game.titleKey)}</Text>
            <Text style={[styles.number, { color: theme.mutedText }]}>
              #{day}
            </Text>
          </View>
          <Text style={[styles.description, { color: theme.mutedText }]}>
            {t(game.descriptionKey)}
          </Text>
          <View
            darkColor="transparent"
            lightColor="transparent"
            style={styles.ctaRow}
          >
            <Text style={[styles.cta, { color: theme.tint }]}>
              {score === undefined
                ? t(started ? "gameResume" : "dailyChallengeCta")
                : t("dailyDone", { score })}
            </Text>
            <Ionicons
              color={theme.tint}
              name={score === undefined ? "arrow-forward" : "checkmark-circle"}
              size={16}
            />
          </View>
        </View>
      </AnimatedPressable>
      {score === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={share}
          style={styles.share}
        >
          <Ionicons color={theme.tint} name="share-social-outline" size={16} />
          <Text style={[styles.cta, { color: theme.tint }]}>
            {t("dailyShare")}
          </Text>
        </Pressable>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  accent: { bottom: 0, left: 0, position: "absolute", top: 0, width: 4 },
  body: { gap: 8 },
  card: {
    borderRadius: Radius.panel + 4,
    borderWidth: 1,
    marginBottom: 4,
    overflow: "hidden",
    padding: Spacing.lg,
    paddingLeft: Spacing.xl,
  },
  cta: { fontSize: 13, fontWeight: "700" },
  ctaRow: { alignItems: "center", flexDirection: "row", gap: 6, marginTop: 2 },
  description: { fontSize: 14, lineHeight: 20 },
  number: { fontSize: 13, fontWeight: "700" },
  share: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  title: { fontSize: 17, fontWeight: "700" },
  top: { alignItems: "center", flexDirection: "row", gap: 10 },
});
