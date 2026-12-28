import { Pressable, StyleSheet } from "react-native";

import GameArt from "@/components/GameArt";
import { Text, View } from "@/components/Themed";
import { gameLook, LOOKS, ON_LOOK } from "@/constants/GameLooks";
import { Radius, Shadow, Spacing } from "@/constants/Spacing";
import { useTranslation } from "@/hooks/useTranslation";

const LOOK = LOOKS.violet;

interface Props {
  onPress: () => void;
}

/** Empty state for a brand-new profile (no game played yet). */
export default function WelcomeCard({ onPress }: Props) {
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: LOOK.color, borderColor: LOOK.edge },
      ]}
    >
      <GameArt look={gameLook(null)} />
      <Text style={[styles.title, { color: ON_LOOK }]}>
        {t("homeWelcomeTitle")}
      </Text>
      <Text style={[styles.hint, { color: ON_LOOK }]}>
        {t("homeWelcomeHint")}
      </Text>
      <Pressable onPress={onPress} style={styles.btn}>
        <Text style={[styles.btnText, { color: LOOK.color }]}>
          {t("homeWelcomeCta")}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: ON_LOOK,
    borderRadius: 20,
    marginTop: 4,
    paddingHorizontal: 24,
    paddingVertical: 13,
  },
  btnText: { fontSize: 14, fontWeight: "700" },
  card: {
    alignItems: "center",
    borderBottomWidth: 6,
    borderRadius: Radius.xl,
    gap: 8,
    marginBottom: 6,
    marginTop: Spacing.lg,
    padding: Spacing.xl,
    ...Shadow.card,
  },
  hint: { fontSize: 13, lineHeight: 19, textAlign: "center" },
  title: { fontSize: 18, fontWeight: "700" },
});
