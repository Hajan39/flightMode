import { StyleSheet } from "react-native";

import AnimatedPressable from "@/components/AnimatedPressable";
import IconBadge from "@/components/IconBadge";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { LOOKS } from "@/constants/GameLooks";
import type { Destination } from "@/data/destinations";
import { getPhraseLanguage } from "@/data/phrases";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  destination: Destination | undefined;
  onOpenConverter: (href: string) => void;
  onOpenPhrasebook: (href: string) => void;
}

/** Two half-width tiles: phrasebook + converter, deep-linked to the destination. */
export default function TravelToolsRow({
  destination,
  onOpenPhrasebook,
  onOpenConverter,
}: Props) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t } = useTranslation();

  const hasLocalLanguage = Boolean(
    destination && destination.phraseLanguage !== "en"
  );
  const phrasebookHref = hasLocalLanguage
    ? `/phrasebook?lang=${destination?.phraseLanguage}&source=home`
    : "/phrasebook?source=home";
  const converterHref = destination
    ? `/converter?currency=${destination.currencyCode}&source=home`
    : "/converter?source=home";

  return (
    <View style={styles.row}>
      <AnimatedPressable
        onPress={() => onOpenPhrasebook(phrasebookHref)}
        style={[
          styles.tile,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <IconBadge icon="chatbubbles" look={LOOKS.pink} size={52} />
        <Text style={styles.label}>{t("homePhrasebook")}</Text>
        <Text style={[styles.sub, { color: theme.mutedText }]}>
          {hasLocalLanguage
            ? getPhraseLanguage(destination?.phraseLanguage)?.nativeName
            : t("homeToolsPhrasebookHint")}
        </Text>
      </AnimatedPressable>
      <AnimatedPressable
        onPress={() => onOpenConverter(converterHref)}
        style={[
          styles.tile,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <IconBadge icon="swap-horizontal" look={LOOKS.teal} size={52} />
        <Text style={styles.label}>{t("homeConverter")}</Text>
        <Text style={[styles.sub, { color: theme.mutedText }]}>
          {destination ? destination.currencyCode : t("homeToolsConverterHint")}
        </Text>
      </AnimatedPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: "600", marginTop: 8 },
  row: { flexDirection: "row", gap: 12 },
  sub: { fontSize: 12, marginTop: 2, textAlign: "center" },
  tile: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    padding: 20,
  },
});
