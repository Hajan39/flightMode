import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AnimatedPressable from "@/components/AnimatedPressable";
import CurrencyPicker from "@/components/CurrencyPicker";
import { resolveHomeCurrency } from "@/components/currencyDefault";
import IconBadge from "@/components/IconBadge";
import LanguageDropdown from "@/components/LanguageDropdown";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { CATEGORY_LOOKS, type ColorLook, LOOKS } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight } from "@/constants/Typography";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useRatesStore } from "@/store/useRatesStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import type { GameCategory } from "@/types/game";
import { captureAnalyticsEvent } from "@/utils/analytics";

type IconName = ComponentProps<typeof Ionicons>["name"];

const PREF_CATEGORIES: { category: GameCategory; icon: IconName }[] = [
  { category: "brain", icon: "bulb" },
  { category: "reflex", icon: "flash" },
  { category: "strategy", icon: "map" },
  { category: "multiplayer", icon: "people" },
];

/** Scrolling counts as finished after this pause (web has no momentum end). */
const SCROLL_SETTLE_MS = 120;
const CONTENT_MAX_WIDTH = 440;

function useTheme() {
  return Colors[useColorScheme()];
}

/** Two-column tile: informative, or a checkbox when `onPress` is given. */
function Tile({
  checked = false,
  icon,
  label,
  look,
  onPress,
}: {
  checked?: boolean;
  icon: IconName;
  label: string;
  look: ColorLook;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const box = [
    styles.tile,
    {
      backgroundColor: checked ? theme.accentSoft : theme.card,
      borderColor: checked ? theme.tint : theme.border,
    },
  ];
  const content = (
    <>
      <IconBadge icon={icon} look={look} size={44} />
      <Text style={[styles.tileText, { color: theme.text }]}>{label}</Text>
    </>
  );
  if (!onPress) {
    return <View style={box}>{content}</View>;
  }
  return (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, selected: checked }}
      onPress={onPress}
      style={box}
    >
      {content}
      <Ionicons
        color={checked ? theme.tint : theme.border}
        name={checked ? "checkmark-circle" : "ellipse-outline"}
        size={22}
        style={styles.tileCheck}
      />
    </AnimatedPressable>
  );
}

function OfflineTiles() {
  const { t } = useTranslation();
  return (
    <View
      darkColor="transparent"
      lightColor="transparent"
      style={styles.tileGrid}
    >
      <Tile icon="game-controller" label={t("tabsGames")} look={LOOKS.violet} />
      <Tile icon="leaf" label={t("tabsRelax")} look={LOOKS.teal} />
      <Tile icon="chatbubbles" label={t("homePhrasebook")} look={LOOKS.pink} />
      <Tile
        icon="swap-horizontal"
        label={t("homeConverter")}
        look={LOOKS.green}
      />
    </View>
  );
}

function CategoryTiles() {
  const { t } = useTranslation();
  const preferred = useSettingsStore((s) => s.preferredCategories);
  const toggle = useSettingsStore((s) => s.togglePreferredCategory);
  const haptic = useHaptic();
  return (
    <View
      darkColor="transparent"
      lightColor="transparent"
      style={styles.tileGrid}
    >
      {PREF_CATEGORIES.map(({ category, icon }) => (
        <Tile
          checked={preferred.includes(category)}
          icon={icon}
          key={category}
          label={t(`categoryFilter_${category}`)}
          look={CATEGORY_LOOKS[category]}
          onPress={() => {
            haptic.tap();
            toggle(category);
          }}
        />
      ))}
    </View>
  );
}

function LanguageStep() {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <>
      <Text style={[styles.fieldLabel, { color: theme.mutedText }]}>
        {t("onboardingLanguageTitle")}
      </Text>
      <LanguageDropdown showSystemOption={false} />
    </>
  );
}

function CurrencyStep() {
  const { t } = useTranslation();
  const homeCurrency = useSettingsStore((s) => s.homeCurrency);
  const setHomeCurrency = useSettingsStore((s) => s.setHomeCurrency);
  const liveRates = useRatesStore((s) => s.rates);
  return (
    <CurrencyPicker
      label={t("settingsHomeCurrency")}
      onSelect={setHomeCurrency}
      selected={resolveHomeCurrency(homeCurrency, liveRates)}
    />
  );
}

function Page({
  children,
  icon,
  subtitle,
  title,
  width,
}: {
  children: ReactNode;
  icon: IconName;
  subtitle: string;
  title: string;
  width: number;
}) {
  const theme = useTheme();
  return (
    // Scrolls when large text or a small phone makes the step too tall.
    <ScrollView
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      style={{ width }}
    >
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: theme.accentSoft, borderColor: theme.border },
        ]}
      >
        <Ionicons color={theme.tint} name={icon} size={44} />
      </View>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: theme.text }]}
      >
        {title}
      </Text>
      <Text style={[styles.subtitle, { color: theme.mutedText }]}>
        {subtitle}
      </Text>
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={styles.controls}
      >
        {children}
      </View>
    </ScrollView>
  );
}

export default function OnboardingScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const completeOnboarding = useSettingsStore((s) => s.completeOnboarding);
  const haptic = useHaptic();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  // Pages are exactly one window wide; follow rotation / foldable resizes.
  const { width: pageWidth } = useWindowDimensions();

  // After a resize the scroll offset still points at the old page width —
  // snap back to the current page so it isn't left half-scrolled.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-snap only when the width changes, not on every page change
  useEffect(() => {
    scrollRef.current?.scrollTo({
      animated: false,
      x: activeIndex * pageWidth,
    });
  }, [pageWidth]);

  useEffect(
    () => () => {
      if (settleRef.current) {
        clearTimeout(settleRef.current);
      }
    },
    []
  );

  const pages: {
    content: ReactNode;
    icon: IconName;
    key: string;
    subtitle: string;
    title: string;
  }[] = [
    {
      content: <LanguageStep />,
      icon: "airplane",
      key: "welcome",
      subtitle: t("onboardingSubtitle1"),
      title: t("onboardingTitle1"),
    },
    {
      content: <OfflineTiles />,
      icon: "cloud-offline-outline",
      key: "offline",
      subtitle: t("onboardingSubtitle2"),
      title: t("onboardingTitle2"),
    },
    {
      content: <CategoryTiles />,
      icon: "heart-outline",
      key: "preferences",
      subtitle: t("onboardingPrefsSubtitle"),
      title: t("onboardingPrefsTitle"),
    },
    {
      content: <CurrencyStep />,
      icon: "cash-outline",
      key: "currency",
      subtitle: t("onboardingCurrencySubtitle"),
      title: t("onboardingCurrencyTitle"),
    },
  ];
  const isLast = activeIndex === pages.length - 1;

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
    if (settleRef.current) {
      clearTimeout(settleRef.current);
    }
    settleRef.current = setTimeout(
      () => setActiveIndex(Math.max(0, Math.min(pages.length - 1, index))),
      SCROLL_SETTLE_MS
    );
  };

  const finish = () => {
    haptic.success();
    // Keep the preselected currency as the converter default even when the
    // traveller never opened the list (or skipped the step).
    const settings = useSettingsStore.getState();
    if (!settings.homeCurrency) {
      settings.setHomeCurrency(
        resolveHomeCurrency(null, useRatesStore.getState().rates)
      );
    }
    captureAnalyticsEvent("onboarding_complete", {
      page_count: pages.length,
      page_index: activeIndex,
    });
    completeOnboarding();
    router.replace("/(tabs)");
  };

  const next = () => {
    haptic.tap();
    // The scroll events arrive late (or not at all) for a programmatic
    // scroll — update the index here so progress + CTA follow at once.
    setActiveIndex(activeIndex + 1);
    scrollRef.current?.scrollTo({
      animated: true,
      x: (activeIndex + 1) * pageWidth,
    });
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.background,
          paddingBottom: Math.max(insets.bottom, Spacing.lg) + Spacing.sm,
          paddingTop: insets.top + Spacing.md,
        },
      ]}
    >
      <View style={styles.topBar}>
        <View
          accessibilityLabel={t("a11yPageOf", {
            current: activeIndex + 1,
            total: pages.length,
          })}
          accessible
          style={styles.progress}
        >
          {pages.map((page, i) => (
            <View
              key={page.key}
              style={[
                styles.progressStep,
                {
                  backgroundColor:
                    i <= activeIndex ? theme.tint : theme.progressTrack,
                },
              ]}
            />
          ))}
        </View>
        <AnimatedPressable
          hitSlop={10}
          onPress={() => {
            haptic.tap();
            finish();
          }}
          style={styles.skipBtn}
        >
          <Text style={[styles.skipText, { color: theme.mutedText }]}>
            {t("onboardingSkip")}
          </Text>
        </AnimatedPressable>
      </View>

      <ScrollView
        horizontal
        onScroll={handleScroll}
        pagingEnabled
        ref={scrollRef}
        scrollEventThrottle={16}
        showsHorizontalScrollIndicator={false}
        style={styles.scroller}
      >
        {pages.map(({ content, key, ...page }) => (
          <Page {...page} key={key} width={pageWidth}>
            {content}
          </Page>
        ))}
      </ScrollView>

      <AnimatedPressable
        onPress={isLast ? finish : next}
        style={[styles.ctaBtn, { backgroundColor: theme.tint }]}
      >
        <Text style={[styles.ctaText, { color: theme.onTint }]}>
          {isLast ? t("onboardingGetStarted") : t("onboardingNext")}
        </Text>
      </AnimatedPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: {
    alignSelf: "stretch",
    gap: Spacing.sm,
    marginTop: Spacing.xl,
  },
  ctaBtn: {
    alignItems: "center",
    alignSelf: "center",
    borderRadius: 14,
    maxWidth: CONTENT_MAX_WIDTH - 2 * Spacing.xl,
    paddingVertical: 16,
    width: "90%",
  },
  ctaText: { fontSize: 17, fontWeight: FontWeight.black, letterSpacing: 0.5 },
  fieldLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
  iconCircle: {
    alignItems: "center",
    borderRadius: 48,
    borderWidth: 1,
    height: 96,
    justifyContent: "center",
    width: 96,
  },
  page: {
    alignItems: "center",
    alignSelf: "center",
    flexGrow: 1,
    gap: Spacing.md,
    justifyContent: "center",
    maxWidth: CONTENT_MAX_WIDTH,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    width: "100%",
  },
  progress: { flex: 1, flexDirection: "row", gap: 6 },
  progressStep: { borderRadius: 2, flex: 1, height: 4 },
  root: { flex: 1 },
  scroller: { flex: 1 },
  skipBtn: { justifyContent: "center", minHeight: 44 },
  skipText: { fontSize: 15, fontWeight: FontWeight.semibold },
  subtitle: {
    fontSize: FontSize.md,
    lineHeight: 23,
    textAlign: "center",
  },
  tile: {
    borderRadius: Radius.panel,
    borderWidth: 1,
    flexBasis: "45%",
    flexGrow: 1,
    gap: Spacing.sm,
    minHeight: 92,
    padding: Spacing.lg,
  },
  tileCheck: { position: "absolute", right: 12, top: 12 },
  tileGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md },
  tileText: { fontSize: 15, fontWeight: FontWeight.semibold },
  title: { fontSize: 28, fontWeight: FontWeight.black, textAlign: "center" },
  topBar: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: Spacing.lg,
    maxWidth: CONTENT_MAX_WIDTH,
    paddingHorizontal: Spacing.xl,
    width: "100%",
  },
});
