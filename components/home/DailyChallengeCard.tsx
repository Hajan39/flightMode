import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, View as RNView, StyleSheet } from "react-native";

import AnimatedPressable from "@/components/AnimatedPressable";
import { Text } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { gameLook, ON_LOOK } from "@/constants/GameLooks";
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

/** Today's challenge card in the colours of its game. */
export default function DailyChallengeCard({ day, game, onPress }: Props) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t } = useTranslation();
  const look = gameLook(game.id);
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
          { backgroundColor: look.color, borderBottomColor: look.edge },
          Shadow.card,
        ]}
      >
        <RNView style={[styles.bubble, { backgroundColor: look.soft }]} />
        <RNView style={styles.top}>
          <RNView style={styles.titles}>
            <Text style={styles.title}>{t(game.titleKey)}</Text>
            <Text style={styles.description}>{t(game.descriptionKey)}</Text>
          </RNView>
          <RNView
            accessibilityElementsHidden
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.tile, { borderBottomColor: look.soft }]}
          >
            <MaterialCommunityIcons
              color={look.color}
              name={look.art[1]}
              size={42}
            />
          </RNView>
        </RNView>
        <RNView style={styles.bottom}>
          <RNView style={styles.pill}>
            <Text style={[styles.cta, { color: look.color }]}>
              {score === undefined
                ? t(started ? "gameResume" : "dailyChallengeCta")
                : t("dailyDone", { score })}
            </Text>
            <Ionicons
              color={look.color}
              name={score === undefined ? "arrow-forward" : "checkmark-circle"}
              size={16}
            />
          </RNView>
          <Text style={styles.number}>#{day}</Text>
        </RNView>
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
  bottom: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  bubble: {
    borderRadius: 100,
    height: 200,
    opacity: 0.08,
    pointerEvents: "none",
    position: "absolute",
    right: -50,
    top: -80,
    width: 200,
  },
  card: {
    borderBottomWidth: 6,
    borderRadius: Radius.xl,
    gap: Spacing.lg,
    marginBottom: 4,
    overflow: "hidden",
    padding: Spacing.xl,
  },
  cta: { flexShrink: 1, fontSize: 14, fontWeight: "700" },
  description: { color: ON_LOOK, fontSize: 14, lineHeight: 20 },
  number: { color: ON_LOOK, fontSize: 15, fontWeight: "800" },
  pill: {
    alignItems: "center",
    backgroundColor: ON_LOOK,
    borderRadius: Radius.pill,
    flexDirection: "row",
    flexShrink: 1,
    gap: 6,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
  },
  share: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  tile: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderBottomWidth: 4,
    borderRadius: 18,
    height: 64,
    justifyContent: "center",
    width: 64,
  },
  title: { color: ON_LOOK, fontSize: 22, fontWeight: "800" },
  titles: { flex: 1, gap: 4 },
  top: { alignItems: "center", flexDirection: "row", gap: Spacing.md },
});
