import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet } from "react-native";

import DailyChallengeCard from "@/components/home/DailyChallengeCard";
import DestinationCard from "@/components/home/DestinationCard";
import FeaturedArticles, {
  type FeaturedArticle,
} from "@/components/home/FeaturedArticles";
import FlightCard from "@/components/home/FlightCard";
import GameCardRow, { type GameCardItem } from "@/components/home/GameCardRow";
import HomeCtaRow from "@/components/home/HomeCtaRow";
import HomeSection from "@/components/home/HomeSection";
import LandedCard from "@/components/home/LandedCard";
import StatsSnapshot from "@/components/home/StatsSnapshot";
import TravelToolsRow from "@/components/home/TravelToolsRow";
import WelcomeCard from "@/components/home/WelcomeCard";
import NewToTryRow from "@/components/NewToTryRow";
import { usePushGuard } from "@/components/usePushGuard";
import { LOOKS } from "@/constants/GameLooks";
import { Spacing } from "@/constants/Spacing";
import { getDestinationById } from "@/data/destinations";
import { gamesById, getGameById, playTogetherGames } from "@/data/games";
import { hasLanguage, useContentItems } from "@/hooks/useContentItems";
import { useFlightPhase } from "@/hooks/useFlightPhase";
import { useProfileStats } from "@/hooks/useProfileStats";
import { useTabletLayout } from "@/hooks/useTabletLayout";
import { useTranslation } from "@/hooks/useTranslation";
import { getLocalizedText } from "@/i18n/translations";
import {
  getChecklistProgress,
  getCurrentDestinationItemIds,
  useChecklistStore,
} from "@/store/useChecklistStore";
import { useDiscoveryStore } from "@/store/useDiscoveryStore";
import { getRemainingMinutes, useFlightStore } from "@/store/useFlightStore";
import { useGameStore } from "@/store/useGameStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import type { GamePlayMode } from "@/types/game";
import { captureAnalyticsEvent } from "@/utils/analytics";
import { dailyGameId, dailyNumber } from "@/utils/daily";
import { getCurrentFlight } from "@/utils/flightPhase";
import { pickFlightGames } from "@/utils/flightRecommendations";
import {
  cancelFlightReadyReminder,
  cancelJetlagSleepReminder,
} from "@/utils/notifications";
import { isPlusContent } from "@/utils/plusContent";
import { maybeAskForReview } from "@/utils/reviewPrompt";

function getPlayModeLabelKey(playMode?: GamePlayMode) {
  if (playMode === "passAndPlay") {
    return "playTogetherPassAndPlay";
  }
  if (playMode === "sharedScreen") {
    return "playTogetherSharedScreen";
  }
  if (playMode === "crossDevice") {
    return "playTogetherCrossDevice";
  }
  return "playTogetherBestOfMode";
}

export default function HomeScreen() {
  const push = usePushGuard();
  const { language, t } = useTranslation();
  const storedFlight = useFlightStore((s) => s.flight);
  const clearFlight = useFlightStore((s) => s.clearFlight);
  const stats = useProfileStats();
  const articles = useContentItems();
  const gameProgress = useGameStore((s) => s.progress);
  const preferredCategories = useSettingsStore((s) => s.preferredCategories);
  const markGameSeen = useDiscoveryStore((s) => s.markGameSeen);
  const checklistChecked = useChecklistStore((s) => s.checkedIds);
  const checklistCustom = useChecklistStore((s) => s.customItems);
  const checklistProgress = getChecklistProgress(
    { checkedIds: checklistChecked, customItems: checklistCustom },
    getCurrentDestinationItemIds()
  );
  const { capStyle } = useTabletLayout();
  const [tick, setTick] = useState(0);
  // `tick` only exists to re-render every 30 s; read it so the clock lines refresh.
  const nowMs = Date.now() + tick * 0;
  // Past the 48 h landed window the trip is over: Home shows the add-flight
  // state again (the flight stays in the store and the passport log).
  const flight = getCurrentFlight(storedFlight, nowMs);

  const remaining = flight ? getRemainingMinutes(flight, nowMs) : 0;
  const flightDestination = flight?.destinationId
    ? getDestinationById(flight.destinationId)
    : undefined;
  const phase = useFlightPhase(nowMs);

  // Re-render every 30 s to update progress — only while Home is focused and
  // a flight phase is live (no ticking in the background or long after landing).
  useFocusEffect(
    useCallback(() => {
      // Refresh immediately on focus so the clock is never 30 s stale.
      setTick((prev) => prev + 1);
      if (phase === "none") {
        return;
      }
      const interval = setInterval(() => setTick((prev) => prev + 1), 30_000);
      return () => clearInterval(interval);
    }, [phase])
  );
  const landed = phase === "landed";

  useEffect(() => {
    captureAnalyticsEvent("home_phase_shown", { phase });
  }, [phase]);

  // Rating dialog: only while Home is on screen (never over a game), after a pause.
  const gamesPlayed = stats.totalGamesPlayed;
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => maybeAskForReview(gamesPlayed, t), 4000);
      return () => clearTimeout(timer);
    }, [gamesPlayed, t])
  );

  const clearFlightAndReminder = () => {
    clearFlight();
    // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
    void cancelJetlagSleepReminder();
    // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
    void cancelFlightReadyReminder();
  };

  // An upcoming or in-progress flight is one tap from being lost: confirm.
  // After landing the trip is done, so clearing it needs no confirmation.
  const requestClearFlight = () => {
    if (phase !== "preflight" && phase !== "inflight") {
      clearFlightAndReminder();
      return;
    }
    Alert.alert(t("flightClearConfirmTitle"), t("flightClearConfirmMessage"), [
      { style: "cancel", text: t("gameCancel") },
      {
        onPress: clearFlightAndReminder,
        style: "destructive",
        text: t("flightClearConfirm"),
      },
    ]);
  };

  const openFlightEditor = () => push("/flight/edit");

  const openGame = (gameId: string) => {
    captureAnalyticsEvent("home_action_open", { target: "games" });
    push(`/game/${gameId}` as never);
  };

  const openHomeAction = (
    target:
      | "games"
      | "explore"
      | "relax"
      | "profile"
      | "phrasebook"
      | "converter",
    href?: string
  ) => {
    captureAnalyticsEvent("home_action_open", { target });
    if (href) {
      push(href as never);
      return;
    }
    push(target === "profile" ? "/profile" : (`/(tabs)/${target}` as never));
  };

  const openHomeRecommendation = (articleId: string, category: string) => {
    captureAnalyticsEvent("home_recommendation_open", {
      article_id: articleId,
      category,
    });
    push(`/content/${articleId}` as never);
  };

  // Games sized to the remaining flight time.
  const flightGameItems: GameCardItem[] =
    flight && remaining > 0
      ? pickFlightGames(remaining, preferredCategories).map((def) => ({
          id: def.id,
          meta: t("minutesShort", { minutes: def.estimatedTime }),
          title: t(def.titleKey),
        }))
      : [];

  // Recently played games, most recent first.
  const recentGameItems: GameCardItem[] = Object.values(gameProgress)
    .filter((p) => p.timesPlayed > 0)
    .sort((a, b) => b.lastPlayed - a.lastPlayed)
    .slice(0, 4)
    .map((p) => ({ def: getGameById(p.gameId), progress: p }))
    .filter(
      (
        x
      ): x is { def: NonNullable<typeof x.def>; progress: typeof x.progress } =>
        Boolean(x.def)
    )
    .map(({ def, progress }) => ({
      id: def.id,
      meta:
        progress.highScore > 0
          ? t("homeBestScore", { score: progress.highScore })
          : t(def.descriptionKey),
      title: t(def.titleKey),
    }));

  const playTogetherItems: GameCardItem[] = playTogetherGames.map((game) => ({
    id: game.id,
    meta: t(getPlayModeLabelKey(game.playMode)),
    title: t(game.titleKey),
  }));

  let preferredCategoriesEn = ["Travel Tips", "Relax"];
  if (remaining > 120) {
    preferredCategoriesEn = ["Relax", "Health"];
  } else if (remaining > 30) {
    preferredCategoriesEn = ["Travel Tips", "Health"];
  }

  const featuredArticles: FeaturedArticle[] = articles
    // Home teasers stay free articles (Plus guides live in Explore).
    .filter(
      (item) =>
        !isPlusContent(item) && preferredCategoriesEn.includes(item.category.en)
    )
    .slice(0, 2)
    .map((item) => ({
      categoryEn: item.category.en,
      categoryText: getLocalizedText(item.category, language),
      id: item.id,
      isFallback: !hasLanguage(item, language),
      readTime: item.readTime,
      titleText: getLocalizedText(item.title, language),
    }));

  const today = dailyNumber(new Date());
  const challengeOfDay = gamesById[dailyGameId(today)];

  return (
    <ScrollView
      contentContainerStyle={[styles.container, capStyle]}
      style={styles.scroll}
    >
      {/* After landing the screen is about the destination, not the flight. */}
      {landed && flightDestination ? (
        <HomeSection
          delay={80}
          first
          hint={t("homeLandedHint")}
          title={t("homeLandedSection")}
        >
          <LandedCard
            destination={flightDestination}
            nowMs={nowMs}
            onClear={clearFlightAndReminder}
            onEdit={openFlightEditor}
            onOpenConverter={() =>
              openHomeAction(
                "converter",
                `/converter?currency=${flightDestination.currencyCode}&source=landed`
              )
            }
            onOpenPhrasebook={() =>
              openHomeAction(
                "phrasebook",
                `/phrasebook?lang=${flightDestination.phraseLanguage}&source=landed`
              )
            }
            onOpenTips={() =>
              push(`/destinations?focus=${flightDestination.id}` as never)
            }
          />
          <HomeCtaRow
            icon="checkbox"
            label={t("homeChecklistCta", {
              done: checklistProgress.done,
              total: checklistProgress.total,
            })}
            look={LOOKS.plum}
            onPress={() => {
              captureAnalyticsEvent("checklist_open", { source: "home" });
              push("/checklist" as never);
            }}
          />
        </HomeSection>
      ) : (
        <HomeSection
          delay={80}
          first
          hint={t("homeFlightHint")}
          title={t("yourFlight")}
        >
          <FlightCard
            destination={flightDestination}
            flight={flight}
            nowMs={nowMs}
            onAddFlight={openFlightEditor}
            onClear={requestClearFlight}
            onEdit={openFlightEditor}
            phase={phase}
          />
          <HomeCtaRow
            icon="shield-checkmark"
            label={t("homePreflightCta")}
            look={LOOKS.green}
            onPress={() => push("/preflight")}
          />
          <HomeCtaRow
            icon="checkbox"
            label={t("homeChecklistCta", {
              done: checklistProgress.done,
              total: checklistProgress.total,
            })}
            look={LOOKS.plum}
            onPress={() => {
              captureAnalyticsEvent("checklist_open", { source: "home" });
              push("/checklist" as never);
            }}
          />
        </HomeSection>
      )}

      {/* Landed: travel tools and destination tips come before the games. */}
      {landed ? (
        <>
          <HomeSection
            delay={100}
            hint={t("homeToolsHint")}
            title={t("homeToolsTitle")}
          >
            <TravelToolsRow
              destination={flightDestination}
              onOpenConverter={(href) => openHomeAction("converter", href)}
              onOpenPhrasebook={(href) => openHomeAction("phrasebook", href)}
            />
          </HomeSection>
          <HomeSection
            delay={120}
            hint={t("homeDestinationsHint")}
            title={t("homeDestinationsTitle")}
          >
            <DestinationCard
              destination={flightDestination}
              onPress={() =>
                push(
                  flightDestination
                    ? (`/destinations?focus=${flightDestination.id}` as never)
                    : ("/destinations" as never)
                )
              }
            />
          </HomeSection>
        </>
      ) : null}

      <HomeSection
        delay={350}
        hint={t("homeDailyChallengeHint")}
        title={t("dailyChallenge")}
      >
        <DailyChallengeCard
          day={today}
          game={challengeOfDay}
          onPress={() => push(`/game/${challengeOfDay.id}?daily=1` as never)}
        />
      </HomeSection>

      {flightGameItems.length > 0 && (
        <HomeSection
          delay={85}
          hint={t("homeGamesForFlightHint")}
          title={t("homeGamesForFlight")}
        >
          <GameCardRow items={flightGameItems} onOpenGame={openGame} />
        </HomeSection>
      )}

      {recentGameItems.length > 0 && (
        <HomeSection
          delay={90}
          hint={t("homeJumpBackInHint")}
          title={t("homeJumpBackIn")}
        >
          <GameCardRow items={recentGameItems} onOpenGame={openGame} />
        </HomeSection>
      )}

      {stats.totalGamesPlayed === 0 && (
        <HomeSection delay={320}>
          <WelcomeCard onPress={() => push("/(tabs)/games" as never)} />
        </HomeSection>
      )}

      <HomeSection
        delay={330}
        hint={t("homeProgressHint")}
        title={t("profileStats")}
      >
        <StatsSnapshot
          achievementsTotal={stats.achievementsTotal}
          achievementsUnlocked={stats.achievementsUnlocked}
          flights={stats.totalFlights}
          gamesPlayed={stats.totalGamesPlayed}
          onOpenProfile={() => openHomeAction("profile")}
        />
      </HomeSection>

      <HomeSection delay={370}>
        <NewToTryRow
          onOpenGame={(gameId) => {
            markGameSeen(gameId);
            openGame(gameId);
          }}
          t={t}
          title={t("homeNewToTry")}
        />
      </HomeSection>

      <HomeSection
        delay={400}
        hint={t("homePlayTogetherHint")}
        title={t("playTogether")}
      >
        <GameCardRow
          items={playTogetherItems}
          onOpenGame={(gameId) => push(`/game/${gameId}` as never)}
        />
      </HomeSection>

      {landed ? null : (
        <HomeSection
          delay={430}
          hint={t("homeDestinationsHint")}
          title={t("homeDestinationsTitle")}
        >
          <DestinationCard
            destination={flightDestination}
            onPress={() =>
              push(
                flightDestination
                  ? (`/destinations?focus=${flightDestination.id}` as never)
                  : ("/destinations" as never)
              )
            }
          />
        </HomeSection>
      )}

      {landed ? null : (
        <HomeSection
          delay={440}
          hint={t("homeToolsHint")}
          title={t("homeToolsTitle")}
        >
          <TravelToolsRow
            destination={flightDestination}
            onOpenConverter={(href) => openHomeAction("converter", href)}
            onOpenPhrasebook={(href) => openHomeAction("phrasebook", href)}
          />
        </HomeSection>
      )}

      <HomeSection delay={450} title={t("featuredForFlight")}>
        <FeaturedArticles
          articles={featuredArticles}
          onOpenArticle={openHomeRecommendation}
        />
      </HomeSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing["2xl"], paddingBottom: Spacing["4xl"] + 16 },
  scroll: { flex: 1 },
});
