import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Platform,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import DailyDone from "@/components/DailyDone";
import GameRules from "@/components/GameRules";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { gameLook, ON_LOOK } from "@/constants/GameLooks";
import { getGameById } from "@/data/games";
import { DailyProvider } from "@/hooks/useDaily";
import {
  GameViewportProvider,
  gameColumnWidth,
} from "@/hooks/useGameDimensions";
import { GameIdProvider } from "@/hooks/useGameLook";
import { useTranslation } from "@/hooks/useTranslation";
import { useDailyStore } from "@/store/useDailyStore";
import { useDiscoveryStore } from "@/store/useDiscoveryStore";
import { useGameStore } from "@/store/useGameStore";
import { captureAnalyticsEvent } from "@/utils/analytics";
import { dailyGameId, dailyNumber } from "@/utils/daily";
import { runAfterHydration } from "@/utils/hydration";

/** Height of the "same for everyone" line above a daily game. */
const DAILY_BAR_H = 28;

export default function GameScreen() {
  const { daily, id } = useLocalSearchParams<{ daily?: string; id: string }>();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { t } = useTranslation();
  const game = id ? getGameById(id) : undefined;
  // Fixed while the screen is open, so midnight can't swap the level mid-game.
  const [today] = useState(() => dailyNumber(new Date()));
  const day = daily === "1" && dailyGameId(today) === id ? today : null;
  const dailyScore = useDailyStore((s) => s.results[String(today)]);
  // One try a day: a finished daily game opens as its result. The one just
  // finished here stays on the screen with its own result.
  const [finishedHere, setFinishedHere] = useState(false);
  const dailyOver = day !== null && dailyScore !== undefined && !finishedHere;
  // The game picks up its unfinished state when it mounts, so wait for it.
  const [dailyReady, setDailyReady] = useState(false);
  useEffect(
    () => runAfterHydration(useDailyStore, () => setDailyReady(true)),
    []
  );
  const markGameSeen = useDiscoveryStore((s) => s.markGameSeen);
  const window = useWindowDimensions();
  const columnWidth = gameColumnWidth(window.width, window.height);

  // Mark the game as seen so it drops out of the Home "New to try" row.
  useEffect(() => {
    if (id) {
      markGameSeen(id);
    }
  }, [id, markGameSeen]);

  // The first game finished is the day's result.
  useEffect(() => {
    if (day === null) {
      return;
    }
    const gameId = dailyGameId(day);
    return useGameStore.subscribe((state, previous) => {
      const now = state.progress[gameId];
      const before = previous.progress[gameId];
      if (now && now.timesPlayed === (before?.timesPlayed ?? 0) + 1) {
        setFinishedHere(true);
        useDailyStore.getState().recordDaily(day, now.lastScore);
      }
    });
  }, [day]);

  const headerOptions = game
    ? {
        headerRight: () => (
          // The web header has no padding at its right edge.
          <View
            darkColor="transparent"
            lightColor="transparent"
            style={Platform.OS === "web" && { marginRight: 12 }}
          >
            <GameRules
              inline
              rulesKey={game.rulesKey}
              titleKey={game.titleKey}
            />
          </View>
        ),
        headerStyle: { backgroundColor: gameLook(game.id).color },
        headerTintColor: ON_LOOK,
        title: t(game.titleKey),
      }
    : { title: t("stackGame") };

  const GameComponent = useMemo(() => {
    if (!game) {
      return null;
    }
    try {
      return game.loadComponent();
    } catch {
      return null;
    }
  }, [game]);

  useEffect(() => {
    if (!game) {
      return;
    }

    captureAnalyticsEvent("game_start", {
      category: game.category,
      difficulty: game.difficulty,
      estimated_minutes: game.estimatedTime,
      game_id: game.id,
    });
  }, [game]);

  if (!GameComponent) {
    return (
      <>
        <Stack.Screen options={headerOptions} />
        <View style={styles.container}>
          <Text style={styles.notFoundTitle}>{t("gameNotFound", { id })}</Text>
          <Text style={[styles.notFoundHint, { color: theme.mutedText }]}>
            {t("gameNotFoundHint")}
          </Text>
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={headerOptions} />
      <StatusBar barStyle="light-content" />
      <SafeAreaView
        edges={["left", "right", "bottom"]}
        style={[styles.safeArea, { backgroundColor: theme.background }]}
      >
        <GameViewportProvider
          value={{
            height: window.height - (day === null ? 0 : DAILY_BAR_H),
            width: columnWidth,
          }}
        >
          <GameIdProvider value={id ?? null}>
            <DailyProvider value={day}>
              {day === null ? null : (
                <Text
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={1}
                  style={[styles.dailyBar, { color: theme.tint }]}
                >
                  {t("dailyBanner", { number: day })}
                  {dailyScore === undefined || dailyOver
                    ? ""
                    : `  ·  ${t("dailyDone", { score: dailyScore })}`}
                </Text>
              )}
              <View style={[styles.column, { width: columnWidth }]}>
                {dailyOver && game ? (
                  <DailyDone day={day} game={game} score={dailyScore} />
                ) : null}
                {dailyOver || (day !== null && !dailyReady) ? null : (
                  <GameComponent />
                )}
              </View>
            </DailyProvider>
          </GameIdProvider>
        </GameViewportProvider>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  // Portrait column centred on wide screens (see useGameDimensions).
  column: { alignSelf: "center", flex: 1 },
  container: { alignItems: "center", flex: 1, justifyContent: "center" },
  dailyBar: {
    fontSize: 12,
    fontWeight: "700",
    height: DAILY_BAR_H,
    lineHeight: DAILY_BAR_H,
    paddingHorizontal: 12,
    textAlign: "center",
  },
  notFoundHint: { fontSize: 13, marginTop: 6, textAlign: "center" },
  notFoundTitle: { fontSize: 16, fontWeight: "600", textAlign: "center" },
  safeArea: {
    flex: 1,
  },
});
