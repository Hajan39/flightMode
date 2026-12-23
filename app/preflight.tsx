import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import AnimatedPressable from "@/components/AnimatedPressable";
import { pluralKey } from "@/components/plural";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import { usePushGuard } from "@/components/usePushGuard";
import Colors from "@/constants/Colors";
import { gameRegistry } from "@/data/games";
import { getBundledWorldQuestions } from "@/data/worldQuiz";
import { useContentItems } from "@/hooks/useContentItems";
import { useTabletLayout } from "@/hooks/useTabletLayout";
import { useTranslation } from "@/hooks/useTranslation";
import {
  getChecklistProgress,
  getCurrentDestinationItemIds,
  useChecklistStore,
} from "@/store/useChecklistStore";
import { useContentStore } from "@/store/useContentStore";
import { useImageCacheStore } from "@/store/useImageCacheStore";
import { canSyncOnNetwork, useNetworkStore } from "@/store/useNetworkStore";
import { selectQuizDownload, useQuizPackStore } from "@/store/useQuizPackStore";
import { getRatesProvenance, useRatesStore } from "@/store/useRatesStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { captureAnalyticsEvent } from "@/utils/analytics";
import {
  type DownloadState,
  decideDownloadState,
  hasContentSyncEndpoint,
} from "@/utils/contentSync";
import {
  type ArticleImageCounts,
  getArticleImageCounts,
  syncArticleImages,
} from "@/utils/imageSync";

function ReadyRow({
  icon,
  label,
  sublabel,
  theme,
  onPress,
  done = true,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sublabel: string;
  theme: (typeof Colors)["dark"];
  /** When set the row becomes a link (chevron instead of checkmark unless `done`). */
  onPress?: () => void;
  done?: boolean;
}) {
  const Wrapper = onPress ? AnimatedPressable : View;
  return (
    <Wrapper
      style={[styles.row, { borderColor: theme.border }]}
      {...(onPress ? { accessibilityRole: "button" as const, onPress } : {})}
    >
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={[styles.rowIcon, { backgroundColor: theme.accentSoft }]}
      >
        <Ionicons color={theme.tint} name={icon} size={20} />
      </View>
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={styles.rowText}
      >
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={[styles.rowSub, { color: theme.mutedText }]}>
          {sublabel}
        </Text>
      </View>
      {onPress && !done ? (
        <Ionicons color={theme.mutedText} name="chevron-forward" size={22} />
      ) : (
        <Ionicons
          color={theme.successBorder}
          name="checkmark-circle"
          size={22}
        />
      )}
    </Wrapper>
  );
}

type Translate = ReturnType<typeof useTranslation>["t"];

function downloadStateLabel(state: DownloadState, t: Translate) {
  switch (state) {
    case "stored":
      return t("preflightReadyLabel");
    case "downloading":
      return t("preflightDownloadDownloading");
    case "failed":
      return t("preflightRefreshFailed");
    case "blocked":
      return t("preflightRefreshBlocked");
    case "offline":
      return t("preflightDownloadOffline");
    default:
      return t("preflightDownloadMissing");
  }
}

const STATE_ICONS = {
  blocked: "settings-outline",
  failed: "refresh",
  missing: "cloud-download-outline",
  offline: "cloud-offline-outline",
  stored: "checkmark-circle",
} as const;

/** One optional download: what is stored, and what a tap can do about the rest. */
function DownloadRow({
  detail,
  disabled,
  icon,
  label,
  onDownload,
  onOpenSettings,
  state,
  t,
  theme,
}: {
  /** What is on the device right now. */
  detail: string;
  disabled: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onDownload: () => void;
  onOpenSettings: () => void;
  state: DownloadState;
  t: Translate;
  theme: (typeof Colors)["dark"];
}) {
  let onPress: (() => void) | undefined;
  if (state === "blocked") {
    onPress = onOpenSettings;
  } else if (state === "failed" || state === "missing") {
    onPress = onDownload;
  }
  const Wrapper = onPress ? AnimatedPressable : View;
  return (
    <Wrapper
      style={[styles.row, { borderColor: theme.border }]}
      {...(onPress
        ? { accessibilityState: { disabled }, disabled, onPress }
        : {})}
    >
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={[styles.rowIcon, { backgroundColor: theme.accentSoft }]}
      >
        <Ionicons color={theme.tint} name={icon} size={20} />
      </View>
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={styles.rowText}
      >
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={[styles.rowSub, { color: theme.mutedText }]}>
          {detail}
        </Text>
        <Text
          style={[
            styles.rowSub,
            { color: state === "failed" ? theme.text : theme.mutedText },
          ]}
        >
          {downloadStateLabel(state, t)}
        </Text>
      </View>
      {state === "downloading" ? (
        <ActivityIndicator color={theme.tint} size="small" />
      ) : (
        <Ionicons
          color={state === "stored" ? theme.successBorder : theme.mutedText}
          name={STATE_ICONS[state]}
          size={22}
        />
      )}
    </Wrapper>
  );
}

/** Optional online extras: per-download truth + "download everything now". */
function OptionalDownloads({
  articles,
  theme,
}: {
  articles: ReturnType<typeof useContentItems>;
  theme: (typeof Colors)["dark"];
}) {
  const { language, t } = useTranslation();
  const push = usePushGuard();
  const isInternetReachable = useNetworkStore((s) => s.isInternetReachable);
  const networkType = useNetworkStore((s) => s.type);
  const syncNetworkPolicy = useSettingsStore((s) => s.syncNetworkPolicy);

  const contentStatus = useContentStore((s) => s.status);
  const contentVersion = useContentStore((s) => s.version);
  const contentSyncedAt = useContentStore((s) => s.lastSyncAt);
  const syncContent = useContentStore((s) => s.syncContent);
  const quizState = useQuizPackStore();
  const ratesStatus = useRatesStore((s) => s.status);
  const rates = useRatesStore((s) => s.rates);
  const ratesAsOf = useRatesStore((s) => s.ratesAsOf);
  const syncRates = useRatesStore((s) => s.syncRates);
  const imageStatus = useImageCacheStore((s) => s.status);
  const imageCache = useImageCacheStore((s) => s.cache);

  const [downloadingAll, setDownloadingAll] = useState(false);
  // Counted from the files, not the list: the system may have purged some.
  const [images, setImages] = useState<ArticleImageCounts | null>(null);
  useEffect(() => {
    let alive = true;
    // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
    void getArticleImageCounts(articles, imageCache).then((counts) => {
      if (alive) {
        setImages(counts);
      }
    });
    return () => {
      alive = false;
    };
  }, [articles, imageCache]);

  const online = isInternetReachable === true;
  const allowed = canSyncOnNetwork(
    { isInternetReachable, type: networkType },
    syncNetworkPolicy
  );
  const quiz = selectQuizDownload(quizState, language);
  const provenance = getRatesProvenance({ rates, ratesAsOf });

  const rowState = (status: string, stored: boolean, canSync = allowed) =>
    decideDownloadState({
      allowed: canSync,
      failed: status === "error",
      online,
      stored,
      syncing: status === "syncing",
    });
  const states = {
    articles: rowState(
      contentStatus,
      contentVersion !== null && contentSyncedAt !== null,
      allowed && hasContentSyncEndpoint()
    ),
    images: rowState(
      imageStatus,
      images !== null && images.cached >= images.total
    ),
    quiz: rowState(quizState.status, quiz.complete),
    rates: rowState(ratesStatus, provenance.live),
  };
  const all = Object.values(states);
  const busy = downloadingAll || all.includes("downloading");
  const allStored = all.every((state) => state === "stored");

  const downloadArticles = () => syncContent({ force: true });
  const downloadQuiz = () => quizState.syncQuizPacks(language, { force: true });
  const downloadRates = () => syncRates({ force: true });
  const downloadImages = () => syncArticleImages({ retryFailed: "now" });
  const downloadAll = async () => {
    setDownloadingAll(true);
    try {
      // The feed first: it decides which images there are.
      await downloadArticles();
      await downloadQuiz();
      await downloadRates();
      await downloadImages();
    } finally {
      setDownloadingAll(false);
    }
  };
  const openSettings = () => push("/settings");

  let buttonLabel = t("preflightRefresh");
  if (busy) {
    buttonLabel = t("preflightRefreshing");
  } else if (!allowed) {
    buttonLabel = t("a11yOpenSettings");
  } else if (all.includes("failed")) {
    buttonLabel = t("preflightRefreshFailed");
  }

  const rowProps = { disabled: busy, onOpenSettings: openSettings, t, theme };
  return (
    <>
      <Text style={styles.sectionTitle}>{t("preflightDownloadTitle")}</Text>
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={styles.list}
      >
        <DownloadRow
          {...rowProps}
          detail={
            contentVersion !== null && contentSyncedAt !== null
              ? t("preflightDownloadArticlesSynced", {
                  date: new Date(contentSyncedAt).toLocaleDateString(language, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }),
                })
              : t("preflightDownloadBundledOnly")
          }
          icon="newspaper-outline"
          label={t("preflightDownloadArticles")}
          onDownload={downloadArticles}
          state={states.articles}
        />
        <DownloadRow
          {...rowProps}
          detail={t("preflightDownloadQuizCount", {
            bundled: getBundledWorldQuestions(language).length,
            downloaded: quiz.count,
          })}
          icon="help-circle-outline"
          label={t("preflightDownloadQuiz")}
          onDownload={downloadQuiz}
          state={states.quiz}
        />
        <DownloadRow
          {...rowProps}
          detail={t(
            provenance.live ? "converterRatesLive" : "converterRatesAsOf",
            { date: provenance.asOf }
          )}
          icon="cash-outline"
          label={t("preflightDownloadRates")}
          onDownload={downloadRates}
          state={states.rates}
        />
        {images ? (
          <DownloadRow
            {...rowProps}
            detail={t("preflightDownloadImagesCount", { ...images })}
            icon="image-outline"
            label={t("preflightDownloadImages")}
            onDownload={downloadImages}
            state={states.images}
          />
        ) : null}
      </View>

      {allStored ? (
        <View
          style={[
            styles.networkRow,
            {
              backgroundColor: theme.successSurface,
              borderColor: theme.successBorder,
            },
          ]}
        >
          <Ionicons
            color={theme.successBorder}
            name="checkmark-circle"
            size={18}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.networkText, { color: theme.text }]}
          >
            {t("preflightDownloadAllStored")}
          </Text>
        </View>
      ) : null}

      {online ? (
        <AnimatedPressable
          accessibilityState={{ busy, disabled: busy }}
          disabled={busy}
          onPress={() => {
            if (allowed) {
              // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
              void downloadAll();
            } else {
              openSettings();
            }
          }}
          style={[
            styles.refreshBtn,
            { backgroundColor: theme.tint, opacity: busy ? 0.6 : 1 },
          ]}
        >
          <Ionicons
            color={theme.onTint}
            name={allowed ? "cloud-download-outline" : "settings-outline"}
            size={18}
          />
          <Text style={[styles.refreshText, { color: theme.onTint }]}>
            {buttonLabel}
          </Text>
        </AnimatedPressable>
      ) : null}
    </>
  );
}

export default function PreflightScreen() {
  const { capStyle } = useTabletLayout();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { language, t } = useTranslation();
  const push = usePushGuard();

  const articles = useContentItems();
  const checkedIds = useChecklistStore((s) => s.checkedIds);
  const customItems = useChecklistStore((s) => s.customItems);
  const checklist = getChecklistProgress(
    { checkedIds, customItems },
    getCurrentDestinationItemIds()
  );
  const isInternetReachable = useNetworkStore((s) => s.isInternetReachable);

  const online = isInternetReachable === true;
  const gameCount = gameRegistry.length;
  const articleCount = articles.length;

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <ScrollView
        contentContainerStyle={[styles.container, capStyle]}
        style={styles.screen}
      >
        <View
          darkColor="transparent"
          lightColor="transparent"
          style={styles.hero}
        >
          <View
            darkColor="transparent"
            lightColor="transparent"
            style={[styles.heroIcon, { backgroundColor: theme.accentSoft }]}
          >
            <Ionicons color={theme.tint} name="airplane" size={34} />
          </View>
          <Text style={styles.heroTitle}>{t("preflightHeroTitle")}</Text>
          <Text style={[styles.heroSub, { color: theme.mutedText }]}>
            {t("preflightHeroSubtitle")}
          </Text>
        </View>

        <View
          darkColor="transparent"
          lightColor="transparent"
          style={styles.list}
        >
          <ReadyRow
            icon="game-controller-outline"
            label={t(
              pluralKey(language, gameCount, {
                few: "preflightGamesCountFew",
                many: "preflightGamesCountMany",
                one: "preflightGamesCountOne",
                other: "preflightGamesCountOther",
              }),
              { count: gameCount }
            )}
            sublabel={t("preflightReadyLabel")}
            theme={theme}
          />
          <ReadyRow
            icon="document-text-outline"
            label={t(
              pluralKey(language, articleCount, {
                few: "preflightArticlesCountFew",
                many: "preflightArticlesCountMany",
                one: "preflightArticlesCountOne",
                other: "preflightArticlesCountOther",
              }),
              { count: articleCount }
            )}
            sublabel={t("preflightReadyLabel")}
            theme={theme}
          />
          <ReadyRow
            icon="leaf-outline"
            label={t("preflightRelax")}
            sublabel={t("preflightReadyLabel")}
            theme={theme}
          />
          <ReadyRow
            done={checklist.total > 0 && checklist.done >= checklist.total}
            icon="checkbox-outline"
            label={t("preflightChecklistRow")}
            onPress={() => {
              captureAnalyticsEvent("checklist_open", { source: "preflight" });
              push("/checklist");
            }}
            sublabel={t("checklistProgress", {
              done: checklist.done,
              total: checklist.total,
            })}
            theme={theme}
          />
        </View>

        {/* Network status */}
        <View
          style={[
            styles.networkRow,
            {
              backgroundColor: online ? theme.successSurface : theme.card,
              borderColor: online ? theme.successBorder : theme.border,
            },
          ]}
        >
          <Ionicons
            color={online ? theme.successBorder : theme.mutedText}
            name={online ? "wifi" : "airplane-outline"}
            size={18}
          />
          <Text style={[styles.networkText, { color: theme.text }]}>
            {online
              ? t("preflightNetworkOnline")
              : t("preflightNetworkOffline")}
          </Text>
        </View>

        {/* Optional extras to fetch while still online */}
        <OptionalDownloads articles={articles} theme={theme} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 40 },
  hero: { alignItems: "center", gap: 10, marginBottom: 24, marginTop: 8 },
  heroIcon: {
    alignItems: "center",
    borderRadius: 36,
    height: 72,
    justifyContent: "center",
    width: 72,
  },
  heroSub: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 8,
    textAlign: "center",
  },
  heroTitle: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  list: { gap: 10 },
  networkRow: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
    padding: 14,
  },
  networkText: { flex: 1, fontSize: 14, fontWeight: "600" },
  refreshBtn: {
    alignItems: "center",
    borderRadius: 24,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  refreshText: {
    color: "#fff",
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  row: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    padding: 14,
  },
  rowIcon: {
    alignItems: "center",
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  rowLabel: { fontSize: 15, fontWeight: "600" },
  rowSub: { fontSize: 12 },
  rowText: { flex: 1, gap: 2 },
  screen: { flex: 1 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 10,
    marginTop: 24,
  },
});
