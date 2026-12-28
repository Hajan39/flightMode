import { useFonts } from "expo-font";
import "expo-insights";
import { Stack, useRouter, useSegments } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { useEffect, useState } from "react";
import { AppState, StatusBar } from "react-native";
import "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

import AchievementToast from "@/components/AchievementToast";
import {
  AnalyticsBootstrap,
  AnalyticsProvider,
} from "@/components/AnalyticsProvider";
import BillingBootstrap from "@/components/BillingBootstrap";
import ContentSyncBootstrap from "@/components/ContentSyncBootstrap";
import { baseScheme } from "@/components/colorSchemes";
import ImageSyncBootstrap from "@/components/ImageSyncBootstrap";
import NetworkStatusBootstrap from "@/components/NetworkStatusBootstrap";
import NotificationBootstrap from "@/components/NotificationBootstrap";
import OrientationPolicy from "@/components/OrientationPolicy";
import PlayGamesBootstrap from "@/components/PlayGamesBootstrap";
import QuizSyncBootstrap from "@/components/QuizSyncBootstrap";
import RatesSyncBootstrap from "@/components/RatesSyncBootstrap";
import RootErrorBoundary from "@/components/RootErrorBoundary";
import SafeBoundary from "@/components/SafeBoundary";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { useOTAUpdate } from "@/hooks/useOTAUpdate";
import { useTranslation } from "@/hooks/useTranslation";
import { useAchievementStore } from "@/store/useAchievementStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { installGlobalErrorHandler } from "@/utils/errorLogging";
import { runAfterHydration } from "@/utils/hydration";
import { decideRootRedirect } from "@/utils/kidsMode";

// Record uncaught JS errors that a React error boundary cannot catch
// (async callbacks, native module init). Installed at module load — before
// any component renders — so the earliest startup errors are captured.
installGlobalErrorHandler();

// Custom error boundary (logs to logcat + analytics, shows a recoverable
// screen) replacing expo-router's default silent boundary.
export const ErrorBoundary = RootErrorBoundary;

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) {
      throw error;
    }
  }, [error]);

  useEffect(() => {
    if (loaded) {
      hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  // Each non-visual bootstrap is isolated: if one throws while mounting it is
  // logged and skipped (renders null) instead of crashing app startup. The
  // navigation tree (RootStack) is intentionally left to the root
  // ErrorBoundary so a navigation crash shows the recoverable retry screen
  // rather than a blank screen.
  return (
    <AnalyticsProvider>
      <SafeAreaProvider>
        <SafeBoundary name="OrientationPolicy">
          <OrientationPolicy />
        </SafeBoundary>
        <SafeBoundary name="AnalyticsBootstrap">
          <AnalyticsBootstrap />
        </SafeBoundary>
        <SafeBoundary name="NetworkStatusBootstrap">
          <NetworkStatusBootstrap />
        </SafeBoundary>
        <SafeBoundary name="NotificationBootstrap">
          <NotificationBootstrap />
        </SafeBoundary>
        <SafeBoundary name="ContentSyncBootstrap">
          <ContentSyncBootstrap />
        </SafeBoundary>
        <SafeBoundary name="RatesSyncBootstrap">
          <RatesSyncBootstrap />
        </SafeBoundary>
        <SafeBoundary name="QuizSyncBootstrap">
          <QuizSyncBootstrap />
        </SafeBoundary>
        <SafeBoundary name="ImageSyncBootstrap">
          <ImageSyncBootstrap />
        </SafeBoundary>
        <SafeBoundary name="BillingBootstrap">
          <BillingBootstrap />
        </SafeBoundary>
        <SafeBoundary name="PlayGamesBootstrap">
          <PlayGamesBootstrap />
        </SafeBoundary>
        <RootStack />
        <SafeBoundary name="AchievementToast">
          <AchievementToast />
        </SafeBoundary>
      </SafeAreaProvider>
    </AnalyticsProvider>
  );
}

function RootStack() {
  const { t } = useTranslation();
  const router = useRouter();
  const segments = useSegments();
  const isFirstLaunch = useSettingsStore((s) => s.isFirstLaunch);
  const kidsMode = useSettingsStore((s) => s.kidsMode);
  // isFirstLaunch defaults to true until persisted settings load; redirecting
  // before then would send returning users back to onboarding.
  const [settingsHydrated, setSettingsHydrated] = useState(() =>
    useSettingsStore.persist.hasHydrated()
  );
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme] ?? Colors.light;

  useOTAUpdate(t as (key: string) => string);

  // Streak: only after the achievement store really hydrated, on launch and
  // on every return to the foreground — the app often stays alive across days
  // in the background. No timeout fallback: on a failed/slow read the state
  // in memory is defaults, and a streak write would replace the real
  // achievements on disk.
  useEffect(() => {
    const updateStreak = () => useAchievementStore.getState().updateStreak();
    const cancelInitial = runAfterHydration(
      useAchievementStore,
      ({ hydrated }) => {
        if (hydrated) {
          updateStreak();
        }
      },
      { timeoutMs: null }
    );
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active" && useAchievementStore.persist.hasHydrated()) {
        updateStreak();
      }
    });
    return () => {
      cancelInitial();
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const unsubscribe = useSettingsStore.persist.onFinishHydration(() =>
      setSettingsHydrated(true)
    );
    setSettingsHydrated(useSettingsStore.persist.hasHydrated());
    return unsubscribe;
  }, []);

  // Onboarding + kids-mode route lock (pure decision in utils/kidsMode.ts).
  // Read the live values: on the statically rendered web build the first
  // client render uses the store's server snapshot (isFirstLaunch: true,
  // kidsMode: false) even though persisted settings have already loaded.
  useEffect(() => {
    if (!settingsHydrated) {
      return;
    }
    const live = useSettingsStore.getState();
    const target = decideRootRedirect({
      hydrated: settingsHydrated,
      isFirstLaunch: isFirstLaunch && live.isFirstLaunch,
      kidsMode: kidsMode || live.kidsMode,
      segment: segments[0],
    });
    if (target === null) {
      return;
    }
    if (target === "/") {
      // Leaving kids mode: back to the Home already under the kids area
      // (replaces it when there is none, e.g. after a cold start).
      router.dismissTo("/");
      return;
    }
    router.replace(target);
  }, [router, settingsHydrated, isFirstLaunch, kidsMode, segments]);

  return (
    <>
      {/* The base every coloured screen (a game) returns to. */}
      <StatusBar
        barStyle={
          baseScheme(colorScheme) === "light" ? "dark-content" : "light-content"
        }
      />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.card },
          headerTintColor: theme.text,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{ gestureEnabled: false, headerShown: false }}
        />
        <Stack.Screen name="game/[id]" options={{ title: t("stackGame") }} />
        <Stack.Screen
          name="content/[id]"
          options={{ title: t("stackArticle") }}
        />
        <Stack.Screen
          name="flight/edit"
          options={{ presentation: "modal", title: t("stackEditFlight") }}
        />
        <Stack.Screen
          name="settings"
          options={{ presentation: "modal", title: t("stackSettings") }}
        />
        <Stack.Screen
          name="profile"
          options={{ presentation: "modal", title: t("stackProfile") }}
        />
        <Stack.Screen
          name="preflight"
          options={{ presentation: "modal", title: t("stackPreflight") }}
        />
        <Stack.Screen
          name="destinations"
          options={{ title: t("stackDestinations") }}
        />
        <Stack.Screen
          name="checklist"
          options={{ presentation: "modal", title: t("stackChecklist") }}
        />
        <Stack.Screen
          name="converter"
          options={{ presentation: "modal", title: t("stackConverter") }}
        />
        <Stack.Screen
          name="plus"
          options={{ presentation: "modal", title: "FlightMode Plus" }}
        />
        <Stack.Screen
          name="phrasebook"
          options={{ title: t("stackPhrasebook") }}
        />
        <Stack.Screen
          name="kids"
          options={{ gestureEnabled: false, headerShown: false }}
        />
      </Stack>
    </>
  );
}
