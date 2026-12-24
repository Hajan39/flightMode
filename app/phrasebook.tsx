import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SelectField from "@/components/SelectField";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight } from "@/constants/Typography";
import {
  getPhraseLanguage,
  type PhraseLanguageCode,
  phraseIds,
  phraseLanguageList,
  phraseMeaningKeys,
} from "@/data/phrases";
import { useTabletLayout } from "@/hooks/useTabletLayout";
import { useTranslation } from "@/hooks/useTranslation";
import { useAchievementStore } from "@/store/useAchievementStore";
import { captureAnalyticsEvent, normalizeRouteSource } from "@/utils/analytics";

export default function PhrasebookScreen() {
  const { capStyle } = useTabletLayout();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t } = useTranslation();
  const params = useLocalSearchParams<{
    lang?: string;
    source?: string;
  }>();
  // Route params are optional at runtime; keep the nullable types explicit.
  const lang: string | undefined = params.lang;
  const source: string | undefined = params.source;
  const markPhraseLanguageViewed = useAchievementStore(
    (s) => s.markPhraseLanguageViewed
  );
  const initial: PhraseLanguageCode = getPhraseLanguage(lang)?.code ?? "es";
  const [active, setActive] = useState<PhraseLanguageCode>(initial);
  const language = getPhraseLanguage(active) ?? phraseLanguageList[0];
  useEffect(() => {
    captureAnalyticsEvent("phrasebook_open", {
      language: initial,
      source: normalizeRouteSource(source),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, initial]);

  useEffect(() => {
    markPhraseLanguageViewed(active);
  }, [active, markPhraseLanguageViewed]);

  const selectLanguage = (code: PhraseLanguageCode) => {
    if (code === active) {
      return;
    }
    setActive(code);
    captureAnalyticsEvent("phrasebook_language_changed", { language: code });
  };

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={[styles.picker, capStyle]}
      >
        <SelectField
          icon="language-outline"
          items={phraseLanguageList.map((item) => ({
            subtitle: item.nameEn,
            title: item.nativeName,
            value: item.code,
          }))}
          label={t("homePhrasebook")}
          onSelect={(code) => selectLanguage(code as PhraseLanguageCode)}
          selected={active}
        />
      </View>

      <ScrollView
        contentContainerStyle={[styles.container, capStyle]}
        showsVerticalScrollIndicator={false}
        style={styles.screen}
      >
        <View
          darkColor="transparent"
          lightColor="transparent"
          style={styles.header}
        >
          <Text style={styles.headerTitle}>{language.nativeName}</Text>
          <Text style={[styles.headerSub, { color: theme.mutedText }]}>
            {language.nameEn} · {t("phrasebookSubtitle")}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          {phraseIds.map((id, index) => {
            const phrase = language.phrases[id];
            return (
              <View
                accessibilityLabel={`${t(phraseMeaningKeys[id])}: ${phrase.native}${
                  phrase.roman ? `, ${phrase.roman}` : ""
                }`}
                darkColor="transparent"
                key={id}
                lightColor="transparent"
                style={[
                  styles.row,
                  index > 0 && {
                    borderTopColor: theme.border,
                    borderTopWidth: 1,
                  },
                ]}
              >
                <Text style={[styles.meaning, { color: theme.mutedText }]}>
                  {t(phraseMeaningKeys[id])}
                </Text>
                <Text style={styles.native}>{phrase.native}</Text>
                {phrase.roman ? (
                  <Text style={[styles.roman, { color: theme.mutedText }]}>
                    {phrase.roman}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>

        {language.nonLatin ? (
          <View
            darkColor="transparent"
            lightColor="transparent"
            style={styles.hintRow}
          >
            <Ionicons
              color={theme.mutedText}
              name="information-circle-outline"
              size={16}
            />
            <Text style={[styles.hint, { color: theme.mutedText }]}>
              {t("phrasebookRomanHint")}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.panel,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
  },
  container: { paddingBottom: Spacing["4xl"], paddingHorizontal: Spacing.lg },
  header: { gap: 2, marginBottom: Spacing.lg },
  headerSub: { fontSize: FontSize.sm },
  headerTitle: { fontSize: FontSize["2xl"], fontWeight: FontWeight.bold },
  hint: { flex: 1, fontSize: FontSize.sm, lineHeight: 18 },
  hintRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  meaning: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  native: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    lineHeight: 28,
  },
  picker: { padding: Spacing.lg },
  roman: { fontSize: FontSize.sm, fontStyle: "italic" },
  row: { gap: 2, paddingVertical: Spacing.md },
  screen: { flex: 1 },
});
