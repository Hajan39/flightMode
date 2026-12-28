import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, View as RNView, StyleSheet, Switch } from "react-native";

import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameResult from "@/components/GameResult";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Shadow, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { destinationNames } from "@/data/destinationNames";
import { mapPlaceNames } from "@/data/mapPlaceNames";
import { type MapPlace, mapPlaces } from "@/data/mapPlaces";
import { useDailyNumber, useDailyRandom, useDailySave } from "@/hooks/useDaily";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";

import {
  type Camera,
  distanceKm,
  MAX_SCORE,
  type Point,
  pickPlaces,
  pointsFor,
  project,
  type Region,
  ROUNDS,
  revealCamera,
  startCamera,
  unproject,
  type ViewSize,
  zoomAt,
} from "./logic";
import WorldMap from "./WorldMap";

const GAME_ID = "map-pin";
const ZOOM_STEP = 1.8;

type Phase = "menu" | "guess" | "answer" | "over";

interface SavedMap {
  /** Set once the round is answered. */
  guess: Point | null;
  round: number;
  score: number;
}

export default function MapPinGame() {
  const theme = Colors[useColorScheme()];
  const { language, t } = useTranslation();
  const haptic = useHaptic();
  const day = useDailyNumber();
  const newRandom = useDailyRandom(GAME_ID);
  const updateProgress = useGameStore((s) => s.updateProgress);

  const [phase, setPhase] = useState<Phase>("menu");
  const [region, setRegion] = useState<Region>("world");
  const [borders, setBorders] = useState(true);
  const [places, setPlaces] = useState<MapPlace[]>([]);
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [guess, setGuess] = useState<Point | null>(null);
  const [view, setView] = useState<ViewSize | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [result, setResult] = useState<GameProgressUpdate | null>(null);

  const start = (where: Region) => {
    haptic.tap();
    setRegion(where);
    setPlaces(pickPlaces(mapPlaces, where, newRandom()));
    setRound(0);
    setScore(0);
    setGuess(null);
    setResult(null);
    setCamera(view ? startCamera(where, view) : null);
    setPhase("guess");
  };

  useDailySave<SavedMap>(
    phase === "guess" || phase === "answer"
      ? { guess: phase === "answer" ? guess : null, round, score }
      : null,
    (saved) => {
      start("world");
      setRound(saved.round);
      setScore(saved.score);
      setGuess(saved.guess);
      setPhase(saved.guess ? "answer" : "guess");
    }
  );

  if (phase === "menu") {
    const option = (where: Region, label: string) => (
      <Pressable
        accessibilityRole="button"
        key={where}
        onPress={() => start(where)}
        style={[styles.option, { backgroundColor: theme.tint }]}
      >
        <Text style={[styles.optionText, { color: theme.onTint }]}>
          {label}
        </Text>
      </Pressable>
    );
    return (
      <View style={[styles.menu, { backgroundColor: theme.background }]}>
        <Text style={styles.title}>{t("gameMapPinName")}</Text>
        <Text style={[styles.desc, { color: theme.mutedText }]}>
          {t("gameMapPinDescription")}
        </Text>
        {option("world", t("mapWorld"))}
        {/* The daily game is the same for everybody: world, with help. */}
        {day === null ? option("europe", t("mapEurope")) : null}
        {day === null ? (
          <RNView style={styles.helpRow}>
            <Text style={styles.helpText}>{t("mapHelp")}</Text>
            <Switch
              accessibilityLabel={t("mapHelp")}
              onValueChange={setBorders}
              trackColor={{ false: theme.border, true: theme.tint }}
              value={borders}
            />
          </RNView>
        ) : null}
      </View>
    );
  }

  const place = places[round];
  const [name, country] = mapPlaceNames[language][place.id] ??
    destinationNames[language][place.id] ?? [place.id, ""];
  const target = project(place);
  const km = guess ? Math.round(distanceKm(unproject(guess), place)) : 0;
  const points = pointsFor(km, region);
  const answered = phase !== "guess";

  const confirm = () => {
    if (!guess || phase !== "guess") {
      return;
    }
    setScore((s) => s + points);
    setPhase("answer");
    if (view) {
      setCamera(revealCamera(guess, target, view));
    }
    if (points >= MAX_SCORE / 2) {
      haptic.success();
    } else {
      haptic.tap();
    }
  };

  const next = () => {
    if (phase !== "answer") {
      return;
    }
    haptic.tap();
    if (round + 1 >= places.length) {
      setResult(
        updateProgress(GAME_ID, score, {
          won: score >= (ROUNDS * MAX_SCORE) / 2,
        })
      );
      setPhase("over");
      return;
    }
    setRound((r) => r + 1);
    setGuess(null);
    setCamera(view ? startCamera(region, view) : null);
    setPhase("guess");
  };

  const zoom = (factor: number) => {
    if (camera && view) {
      setCamera(zoomAt(camera, view, { x: view.w / 2, y: view.h / 2 }, factor));
    }
  };
  const zoomButton = (
    icon: "add" | "remove",
    label: string,
    factor: number
  ) => (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={() => zoom(factor)}
      style={[
        styles.zoomBtn,
        { backgroundColor: theme.card, borderColor: theme.border },
        Shadow.card,
      ]}
    >
      <Ionicons color={theme.text} name={icon} size={24} />
    </Pressable>
  );

  const showCountry = (borders || day !== null || answered) && country !== name;
  const canConfirm = answered || guess !== null;

  return (
    <A11yOverlayScope>
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <A11yOverlayContent style={styles.root}>
          <RNView style={styles.header}>
            <RNView style={styles.headerRow}>
              <Text style={[styles.stat, { color: theme.mutedText }]}>
                {t("mpRoundOf", { round: round + 1, total: places.length })}
              </Text>
              <Text style={[styles.stat, { color: theme.mutedText }]}>
                {t("bbScore")} {score}
              </Text>
            </RNView>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.place, { color: theme.text }]}
            >
              {name}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.country, { color: theme.mutedText }]}
            >
              {showCountry ? country : " "}
            </Text>
          </RNView>

          <RNView style={[styles.mapFrame, { borderColor: theme.border }]}>
            <WorldMap
              borders={borders || day !== null}
              camera={camera}
              guess={guess}
              onCamera={setCamera}
              onLayout={(size) => {
                if (size.w !== view?.w || size.h !== view?.h) {
                  setView(size);
                  setCamera(
                    answered && guess
                      ? revealCamera(guess, target, size)
                      : startCamera(region, size)
                  );
                }
              }}
              onPick={(point) => {
                if (phase === "guess") {
                  haptic.tap();
                  setGuess(point);
                }
              }}
              target={answered ? target : null}
              view={view}
            />
            <RNView style={styles.zoom}>
              {zoomButton("add", t("mapZoomIn"), ZOOM_STEP)}
              {zoomButton("remove", t("mapZoomOut"), 1 / ZOOM_STEP)}
            </RNView>
          </RNView>

          <RNView style={styles.footer}>
            <Text
              accessibilityLiveRegion="polite"
              style={[
                styles.message,
                { color: answered ? theme.text : theme.mutedText },
              ]}
            >
              {answered
                ? `${t("mapDistance", { km })}  ·  +${points}`
                : t("mapTap")}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canConfirm }}
              disabled={!canConfirm}
              onPress={answered ? next : confirm}
              style={[
                styles.option,
                {
                  backgroundColor: theme.tint,
                  opacity: canConfirm ? 1 : 0.4,
                },
              ]}
            >
              <Text style={[styles.optionText, { color: theme.onTint }]}>
                {t(answered ? "onboardingNext" : "mapConfirm")}
              </Text>
            </Pressable>
          </RNView>
        </A11yOverlayContent>
        {phase === "over" && result ? (
          <GameResult
            best={result.best}
            isNewBest={result.isNewBest}
            last={result.previousLast}
            onPlayAgain={() => start(region)}
            score={score}
            streak={result.currentStreak > 0 ? result.currentStreak : undefined}
            subtitle={`${score} / ${ROUNDS * MAX_SCORE}`}
            title={t("gameMapPinName")}
          />
        ) : null}
      </View>
    </A11yOverlayScope>
  );
}

const styles = StyleSheet.create({
  country: { fontSize: FontSize.md, textAlign: "center" },
  desc: { ...TextStyle.hint, lineHeight: 20, textAlign: "center" },
  footer: { gap: Spacing.sm, padding: Spacing.md },
  header: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  headerRow: { flexDirection: "row", justifyContent: "space-between" },
  helpRow: {
    alignItems: "center",
    alignSelf: "stretch",
    flexDirection: "row",
    gap: Spacing.md,
    justifyContent: "space-between",
  },
  helpText: { flex: 1, fontSize: FontSize.md },
  mapFrame: { borderBottomWidth: 1, borderTopWidth: 1, flex: 1 },
  menu: {
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
  },
  message: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    textAlign: "center",
  },
  option: {
    alignItems: "center",
    alignSelf: "stretch",
    borderRadius: Radius.button,
    paddingVertical: Spacing.md + 2,
  },
  optionText: { ...TextStyle.buttonSecondary },
  place: {
    fontSize: FontSize["2xl"],
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
  root: { flex: 1 },
  stat: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  title: {
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
  zoom: {
    bottom: Spacing.md,
    gap: Spacing.sm,
    position: "absolute",
    right: Spacing.md,
  },
  zoomBtn: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
});
