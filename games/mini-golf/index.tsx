import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  Pressable,
  View as RNView,
  ScrollView,
  StyleSheet,
} from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import GameControls from "@/components/GameControls";
import GameHero from "@/components/GameHero";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { dragSurface } from "@/constants/dragSurface";
import { GAME_LOOKS, ON_LOOK } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useDailyNumber, useDailyRandom, useDailySave } from "@/hooks/useDaily";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";

import { AimLine, Ball, Ground, Movers, powerColor, WORLDS } from "./Course";
import { HOLES } from "./holes";
import {
  advance,
  FIELD_H,
  FIELD_W,
  type GolfState,
  generateHole,
  type Hole,
  hasMovers,
  newState,
  STEP_S,
  scoreFor,
  shoot,
  starsFor,
} from "./logic";

const GAME_ID = "mini-golf";
const FRAME_MS = 16;
/** At most this many simulation steps per frame (after a stall). */
const MAX_STEPS = 24;
/** Drag of this length (field units) is full power. */
const FULL_DRAG = 0.42;
/** Shorter drags cancel the shot. */
const MIN_DRAG = 0.04;
const DAILY_LEVEL = 0;

const LOOK = GAME_LOOKS["mini-golf"];
const HOLES_PER_WORLD = 6;
/** The hole picker shows the holes in rounds of 18, like a real course. */
const ROUND = 18;
const ROUNDS = Array.from({ length: Math.ceil(HOLES.length / ROUND) }, (_, r) =>
  HOLES.slice(r * ROUND, (r + 1) * ROUND).map((_hole, i) => r * ROUND + i + 1)
);
/** Wooden frame around the course. */
const FRAME_PX = 9;
const STAR = "#ffc83d";
const CONFETTI = ["#ff5a4a", "#ffd23f", "#4ade80", "#4fa3ff", "#ff5fa2"];

/** Worlds change every six holes; the daily hole takes them in turn. */
const worldOf = (level: number, day: number | null) =>
  WORLDS[
    (level === DAILY_LEVEL
      ? (day ?? 0)
      : Math.floor((level - 1) / HOLES_PER_WORLD)) % WORLDS.length
  ];

const NO_STARS: Record<string, number> = {};

type Phase = "menu" | "playing" | "won";

interface Aim {
  angle: number;
  power: number;
}

function Stars({
  count,
  empty,
  size,
}: {
  count: number;
  /** Colour of the stars not earned yet. */
  empty: string;
  size: number;
}) {
  return (
    <RNView style={styles.stars}>
      {[1, 2, 3].map((i) => (
        <Ionicons
          color={i <= count ? STAR : empty}
          key={i}
          name="star"
          size={size}
        />
      ))}
    </RNView>
  );
}

/** Pieces of paper around the result; the same ones every time. */
function Confetti() {
  return (
    <RNView pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: 28 }, (_, i) => (
        <Animated.View
          entering={ZoomIn.delay(20 * i).springify()}
          key={`paper-${i + 1}`}
          style={[
            styles.paper,
            {
              backgroundColor: CONFETTI[i % CONFETTI.length],
              left: `${(i * 37 + 5) % 97}%`,
              top: `${(i * 53 + 3) % 95}%`,
              transform: [{ rotate: `${(i * 47) % 180}deg` }],
            },
          ]}
        />
      ))}
    </RNView>
  );
}

/** A little hole for the start screen. */
const ART_HOLE: Hole = {
  bumpers: [[0.84, 0.2, 0.05]],
  hole: [0.62, 0.2],
  par: 1,
  sand: [[0.72, 0.38, 0.24, 0.14]],
  start: [0.2, 0.46],
  walls: [[0.36, 0, 0.36, 0.28]],
};
const ART_SCALE = 200;
const ART_BALL = newState(ART_HOLE);

function Art() {
  return (
    <RNView style={styles.art}>
      <Ground hole={ART_HOLE} scale={ART_SCALE} world={WORLDS[0]} />
      <Movers hole={ART_HOLE} scale={ART_SCALE} t={0} />
      <Ball golf={ART_BALL} scale={ART_SCALE} />
    </RNView>
  );
}

export default function MiniGolfGame() {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const haptic = useHaptic();
  const router = useRouter();
  const day = useDailyNumber();
  const newRandom = useDailyRandom(GAME_ID);
  const updateProgress = useGameStore((s) => s.updateProgress);
  const levelStars =
    useGameStore((s) => s.progress[GAME_ID]?.levelStars) ?? NO_STARS;

  const [phase, setPhase] = useState<Phase>("menu");
  const [level, setLevel] = useState(1);
  const [hole, setHole] = useState<Hole>(HOLES[0]);
  const [golf, setGolf] = useState<GolfState>(() => newState(HOLES[0]));
  const [aim, setAim] = useState<Aim | null>(null);
  const [splash, setSplash] = useState(false);
  const [area, setArea] = useState<{ h: number; w: number } | null>(null);

  // The simulation runs in refs; state only mirrors it for drawing.
  const golfRef = useRef(golf);
  const frameRef = useRef(0);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const splashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (splashTimer.current) {
        clearTimeout(splashTimer.current);
      }
    },
    []
  );

  const apply = (next: GolfState) => {
    golfRef.current = next;
    setGolf(next);
  };

  const startLevel = (id: number) => {
    const next = id === DAILY_LEVEL ? generateHole(newRandom()) : HOLES[id - 1];
    haptic.tap();
    setLevel(id);
    setHole(next);
    setAim(null);
    setSplash(false);
    dragRef.current = null;
    apply(newState(next));
    setPhase("playing");
  };

  // A shot counts from the moment it is played: left while the ball rolls,
  // the game goes on from where the ball lay.
  useDailySave<{ strokes: number; x: number; y: number }>(
    phase === "playing" && level === DAILY_LEVEL
      ? {
          strokes: golf.strokes,
          x: golf.moving ? golf.restX : golf.x,
          y: golf.moving ? golf.restY : golf.y,
        }
      : null,
    (saved) => {
      startLevel(DAILY_LEVEL);
      apply({ ...golfRef.current, ...saved });
    }
  );

  const finish = (final: GolfState) => {
    haptic.success();
    updateProgress(GAME_ID, scoreFor(final.strokes, hole.par), {
      levelStarsPatch:
        level === DAILY_LEVEL
          ? undefined
          : { [String(level)]: starsFor(final.strokes, hole.par) },
      won: true,
    });
    setPhase("won");
  };

  const frame = () => {
    if (golfRef.current.sunk) {
      return; // a late tick: the result is already recorded
    }
    const now = Date.now();
    const steps = Math.min(
      MAX_STEPS,
      Math.max(0, Math.round((now - frameRef.current) / 1000 / STEP_S))
    );
    frameRef.current = now;
    const { events, state } = advance(hole, golfRef.current, steps);
    apply(state);
    if (events.includes("water")) {
      haptic.error();
      setSplash(true);
      if (splashTimer.current) {
        clearTimeout(splashTimer.current);
      }
      splashTimer.current = setTimeout(() => setSplash(false), 1600);
    } else if (events.length > 0) {
      haptic.tap();
    }
    if (state.sunk) {
      finish(state);
    }
  };

  // Frames are needed only while something on the hole moves.
  const live = phase === "playing" && (golf.moving || hasMovers(hole));
  const frameNow = useRef(frame);
  useEffect(() => {
    frameNow.current = frame;
  });
  useEffect(() => {
    if (!live) {
      return;
    }
    frameRef.current = Date.now();
    const id = setInterval(() => frameNow.current(), FRAME_MS);
    return () => clearInterval(id);
  }, [live]);

  /* -------------------------------------------------------------- aiming */

  const scale = area
    ? Math.min(
        (area.w - 2 * FRAME_PX) / FIELD_W,
        (area.h - 2 * FRAME_PX) / FIELD_H
      )
    : 0;

  const dragTo = (e: GestureResponderEvent) => {
    const from = dragRef.current;
    if (!from || golfRef.current.moving) {
      return;
    }
    const dx = (from.x - e.nativeEvent.pageX) / scale;
    const dy = (from.y - e.nativeEvent.pageY) / scale;
    const length = Math.hypot(dx, dy);
    setAim(
      length < MIN_DRAG
        ? null
        : { angle: Math.atan2(dy, dx), power: Math.min(1, length / FULL_DRAG) }
    );
  };

  const releaseShot = () => {
    dragRef.current = null;
    setAim(null);
    if (aim && phase === "playing" && !golfRef.current.moving) {
      haptic.tap();
      setSplash(false);
      apply(shoot(golfRef.current, aim.angle, aim.power));
    }
  };

  const quit = () => {
    haptic.tap();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  /* ---------------------------------------------------------------- menu */

  const starsOf = (id: number) => levelStars[String(id)] ?? 0;
  // The first hole without stars after the last one finished.
  const played = HOLES.reduce(
    (last, _hole, i) => (starsOf(i + 1) > 0 ? i + 1 : last),
    0
  );
  const upNext = played < HOLES.length ? played + 1 : 0;

  if (phase === "menu") {
    return (
      <ScrollView
        contentContainerStyle={styles.menu}
        showsVerticalScrollIndicator={false}
      >
        <GameHero
          art={<Art />}
          description={t("gameMiniGolfDescription")}
          look={LOOK}
          title={t("gameMiniGolfName")}
        />
        {day === null ? (
          <>
            {upNext > 1 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => startLevel(upNext)}
                style={[
                  styles.button,
                  { backgroundColor: LOOK.color, borderBottomColor: LOOK.edge },
                ]}
              >
                <Text style={[styles.buttonText, { color: ON_LOOK }]}>
                  {`${t("nextLevel")} · ${upNext}`}
                </Text>
              </Pressable>
            ) : null}
            {ROUNDS.map((ids) => (
              <RNView key={ids[0]} style={styles.round}>
                <RNView style={styles.roundHead}>
                  <Text style={[styles.section, { color: theme.mutedText }]}>
                    {`${ids[0]}–${ids.at(-1)}`}
                  </Text>
                  <Text style={[styles.section, { color: theme.mutedText }]}>
                    {`★ ${ids.reduce((sum, id) => sum + starsOf(id), 0)} / ${ids.length * 3}`}
                  </Text>
                </RNView>
                <RNView style={styles.levelGrid}>
                  {ids.map((id) => {
                    const world = worldOf(id, null);
                    return (
                      <Pressable
                        accessibilityLabel={t("levelLabel", { level: id })}
                        accessibilityRole="button"
                        key={id}
                        onPress={() => startLevel(id)}
                        style={[
                          styles.levelBtn,
                          {
                            backgroundColor: world.dark,
                            borderBottomColor: world.turf,
                          },
                        ]}
                      >
                        <Text style={styles.levelText}>{id}</Text>
                        <Stars
                          count={starsOf(id)}
                          empty="rgba(255,255,255,0.3)"
                          size={11}
                        />
                      </Pressable>
                    );
                  })}
                </RNView>
              </RNView>
            ))}
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => startLevel(DAILY_LEVEL)}
            style={[
              styles.button,
              { backgroundColor: LOOK.color, borderBottomColor: LOOK.edge },
            ]}
          >
            <Text style={[styles.buttonText, { color: ON_LOOK }]}>
              {t("play")}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    );
  }

  /* --------------------------------------------------------------- field */

  const px = (v: number) => v * scale;
  const world = worldOf(level, day);

  let hint = t("mgAim");
  if (phase === "won") {
    hint = "";
  } else if (splash) {
    hint = t("mgWater");
  } else if (aim) {
    hint = `${Math.round(aim.power * 100)} %`;
  }
  const stars = starsFor(golf.strokes, hole.par);
  const nextId = level !== DAILY_LEVEL && level < HOLES.length ? level + 1 : 0;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <RNView style={styles.topBar}>
        <RNView style={styles.stats}>
          <Text style={styles.stat}>
            {level === DAILY_LEVEL
              ? t("gameMiniGolfName")
              : t("levelLabel", { level })}
          </Text>
          <Text style={[styles.stat, { color: theme.mutedText }]}>
            {t("mgPar", { count: hole.par })}
          </Text>
          <Text style={styles.stat}>
            {t("mgStrokes", { count: golf.strokes })}
          </Text>
        </RNView>
        <GameControls
          hidePause
          onReset={phase === "playing" ? () => startLevel(level) : undefined}
        />
      </RNView>

      <RNView
        onLayout={(e) =>
          setArea({
            h: e.nativeEvent.layout.height,
            w: e.nativeEvent.layout.width,
          })
        }
        style={styles.fieldArea}
      >
        {scale > 0 ? (
          <RNView
            onResponderGrant={(e) => {
              dragRef.current = {
                x: e.nativeEvent.pageX,
                y: e.nativeEvent.pageY,
              };
            }}
            onResponderMove={dragTo}
            onResponderRelease={releaseShot}
            onResponderTerminate={() => {
              dragRef.current = null;
              setAim(null);
            }}
            onResponderTerminationRequest={() => false}
            onStartShouldSetResponder={() => phase === "playing"}
            style={[
              styles.field,
              dragSurface,
              {
                backgroundColor: world.turf,
                borderColor: world.frame,
                height: px(FIELD_H) + 2 * FRAME_PX,
                width: px(FIELD_W) + 2 * FRAME_PX,
              },
            ]}
            testID="golf-field"
          >
            <RNView pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Ground hole={hole} scale={scale} world={world} />
              {aim ? (
                <AimLine aim={aim} golf={golf} hole={hole} scale={scale} />
              ) : null}
              {golf.sunk ? null : <Ball golf={golf} scale={scale} />}
              <Movers hole={hole} scale={scale} t={golf.t} />
            </RNView>
          </RNView>
        ) : null}
        {phase === "won" ? <Confetti /> : null}
        {phase === "won" ? (
          <Animated.View
            entering={ZoomIn.duration(220)}
            style={[
              styles.panel,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={styles.wonTitle}>
              {golf.strokes === 1
                ? t("mgHoleInOne")
                : t("mgStrokes", { count: golf.strokes })}
            </Text>
            <Stars count={stars} empty={theme.border} size={40} />
            <RNView style={styles.buttons}>
              <Pressable
                accessibilityRole="button"
                onPress={day === null ? () => startLevel(level) : quit}
                style={[
                  styles.button,
                  styles.half,
                  {
                    backgroundColor: theme.surface,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <Text style={[styles.buttonText, { color: theme.text }]}>
                  {t(day === null ? "playAgain" : "gameQuit")}
                </Text>
              </Pressable>
              {nextId > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => startLevel(nextId)}
                  style={[
                    styles.button,
                    styles.half,
                    {
                      backgroundColor: LOOK.color,
                      borderBottomColor: LOOK.edge,
                    },
                  ]}
                >
                  <Text style={[styles.buttonText, { color: ON_LOOK }]}>
                    {t("nextLevel")}
                  </Text>
                </Pressable>
              ) : null}
            </RNView>
          </Animated.View>
        ) : null}
      </RNView>

      <RNView style={[styles.power, { backgroundColor: theme.surface }]}>
        {aim ? (
          <RNView
            style={[
              styles.powerFill,
              {
                backgroundColor: powerColor(aim.power),
                width: `${Math.round(aim.power * 100)}%`,
              },
            ]}
          />
        ) : null}
      </RNView>
      <Text
        accessibilityLiveRegion="polite"
        style={[
          styles.hint,
          { color: splash ? theme.danger : theme.mutedText },
        ]}
      >
        {hint}
      </Text>
      {level === DAILY_LEVEL ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic.tap();
            setPhase("menu");
          }}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: theme.tint }]}>
            {t("selectLevel")}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  art: {
    backgroundColor: WORLDS[0].turf,
    borderColor: WORLDS[0].frame,
    borderRadius: 14,
    borderWidth: 6,
    height: 124,
    overflow: "hidden",
    width: 212,
  },
  button: {
    alignItems: "center",
    alignSelf: "stretch",
    borderBottomWidth: 4,
    borderRadius: Radius.panel,
    justifyContent: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  buttons: { alignSelf: "stretch", flexDirection: "row", gap: Spacing.sm },
  buttonText: { ...TextStyle.buttonSecondary, textAlign: "center" },
  field: {
    borderRadius: Radius.panel,
    borderWidth: FRAME_PX,
    boxShadow: "0px 6px 14px rgba(0,0,0,0.28)",
    overflow: "hidden",
    userSelect: "none",
  },
  fieldArea: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    margin: 4,
  },
  half: { flex: 1 },
  hint: { ...TextStyle.hint, minHeight: 20, textAlign: "center" },
  levelBtn: {
    alignItems: "center",
    borderBottomWidth: 4,
    borderRadius: Radius.button,
    gap: 2,
    height: 58,
    justifyContent: "center",
    width: 58,
  },
  levelGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    justifyContent: "center",
  },
  levelText: {
    color: ON_LOOK,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.black,
  },
  link: {
    alignSelf: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  linkText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  menu: {
    alignItems: "center",
    alignSelf: "center",
    flexGrow: 1,
    gap: Spacing.md,
    justifyContent: "center",
    maxWidth: 480,
    padding: Spacing.xl,
    width: "100%",
  },
  // Over the course, so the field keeps its size when the ball drops.
  panel: {
    alignItems: "center",
    alignSelf: "center",
    borderRadius: Radius.card,
    borderWidth: 1,
    gap: Spacing.xs,
    maxWidth: 360,
    padding: Spacing.lg,
    position: "absolute",
    width: "86%",
  },
  paper: { borderRadius: 2, height: 14, position: "absolute", width: 8 },
  power: {
    alignSelf: "center",
    borderRadius: 5,
    height: 10,
    maxWidth: 320,
    overflow: "hidden",
    width: "70%",
  },
  powerFill: { borderRadius: 5, height: 10 },
  root: { flex: 1, gap: Spacing.sm, padding: Spacing.md },
  round: { alignSelf: "stretch", gap: Spacing.sm },
  roundHead: { flexDirection: "row", justifyContent: "space-between" },
  section: { ...TextStyle.statLabel },
  stars: { flexDirection: "row", gap: 2 },
  stat: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  stats: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  topBar: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  wonTitle: { fontSize: FontSize.xl, fontWeight: FontWeight.black },
});
