import { useEffect, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  Pressable,
  View as RNView,
  ScrollView,
  StyleSheet,
} from "react-native";
import GameControls from "@/components/GameControls";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { dragSurface } from "@/constants/dragSurface";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useDailyNumber, useDailyRandom } from "@/hooks/useDaily";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";

import { HOLES } from "./holes";
import {
  advance,
  BALL_R,
  FIELD_H,
  FIELD_W,
  type GolfState,
  generateHole,
  HOLE_R,
  type Hole,
  hasMovers,
  newState,
  PORTAL_R,
  previewPath,
  STEP_S,
  scoreFor,
  shoot,
  sliderSegment,
  spinnerSegment,
  starsFor,
  WALL_R,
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

/** The course keeps its own colours in every theme, like a real green. */
const TURF = "#3f8f4f";
const WALL = "#5b3a1e";
const SAND = "#e6d08f";
const ICE = "#cfeefc";
const WATER = "#2f7fc1";
const MOVER = "#d9482b";
const BUMPER = "#f2b632";

const NO_STARS: Record<string, number> = {};

type Phase = "menu" | "playing" | "won";
type Segment = readonly [number, number, number, number];

interface Aim {
  angle: number;
  power: number;
}

function Stars({ count, size }: { count: number; size: number }) {
  return (
    <RNView style={styles.stars}>
      {[1, 2, 3].map((i) => (
        <Text key={i} style={{ fontSize: size, opacity: i <= count ? 1 : 0.2 }}>
          ⭐
        </Text>
      ))}
    </RNView>
  );
}

export default function MiniGolfGame() {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const haptic = useHaptic();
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

  const scale = area ? Math.min(area.w / FIELD_W, area.h / FIELD_H) : 0;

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

  /* ---------------------------------------------------------------- menu */

  if (phase === "menu") {
    return (
      <View style={[styles.menu, { backgroundColor: theme.background }]}>
        <Text style={styles.title}>{t("gameMiniGolfName")}</Text>
        <Text style={[styles.desc, { color: theme.mutedText }]}>
          {t("gameMiniGolfDescription")}
        </Text>
        {day === null ? (
          <>
            <Text style={[styles.section, { color: theme.mutedText }]}>
              {t("selectLevel")}
            </Text>
            <ScrollView contentContainerStyle={styles.levelGrid}>
              {HOLES.map((_, i) => {
                const id = i + 1;
                return (
                  <Pressable
                    accessibilityLabel={t("levelLabel", { level: id })}
                    accessibilityRole="button"
                    key={id}
                    onPress={() => startLevel(id)}
                    style={[
                      styles.levelBtn,
                      {
                        backgroundColor: theme.card,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Text style={styles.levelText}>{id}</Text>
                    <Stars count={levelStars[String(id)] ?? 0} size={9} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => startLevel(DAILY_LEVEL)}
            style={[styles.button, { backgroundColor: theme.tint }]}
          >
            <Text style={[styles.buttonText, { color: theme.onTint }]}>
              {t("play")}
            </Text>
          </Pressable>
        )}
      </View>
    );
  }

  /* --------------------------------------------------------------- field */

  const px = (v: number) => v * scale;
  const rect = (
    [x, y, w, h]: readonly [number, number, number, number],
    color: string,
    key: string,
    label?: string
  ) => (
    <RNView
      key={key}
      style={[
        styles.zone,
        {
          backgroundColor: color,
          height: px(h),
          left: px(x),
          top: px(y),
          width: px(w),
        },
      ]}
    >
      {label ? (
        <Text style={[styles.zoneText, { fontSize: px(0.07) }]}>{label}</Text>
      ) : null}
    </RNView>
  );
  const bar = ([x1, y1, x2, y2]: Segment, color: string, key: string) => {
    const length = Math.hypot(x2 - x1, y2 - y1) + 2 * WALL_R;
    return (
      <RNView
        key={key}
        style={[
          styles.bar,
          {
            backgroundColor: color,
            borderRadius: px(WALL_R),
            height: px(2 * WALL_R),
            left: px((x1 + x2 - length) / 2),
            top: px((y1 + y2) / 2 - WALL_R),
            transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }],
            width: px(length),
          },
        ]}
      />
    );
  };
  const disc = (
    [x, y]: readonly [number, number],
    r: number,
    color: string,
    key: string,
    border?: string
  ) => (
    <RNView
      key={key}
      style={[
        styles.disc,
        {
          backgroundColor: color,
          borderColor: border,
          borderRadius: px(r),
          borderWidth: border ? Math.max(1, px(0.008)) : 0,
          height: px(2 * r),
          left: px(x - r),
          top: px(y - r),
          width: px(2 * r),
        },
      ]}
    />
  );
  const windArrow = (ax: number, ay: number) => {
    if (Math.abs(ax) >= Math.abs(ay)) {
      return ax > 0 ? "› › ›" : "‹ ‹ ‹";
    }
    return ay > 0 ? "⌄ ⌄ ⌄" : "⌃ ⌃ ⌃";
  };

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
              { height: px(FIELD_H), width: px(FIELD_W) },
            ]}
            testID="golf-field"
          >
            <RNView pointerEvents="none" style={StyleSheet.absoluteFill}>
              {hole.sand?.map((r, i) => rect(r, SAND, `s${i}`))}
              {hole.ice?.map((r, i) => rect(r, ICE, `i${i}`))}
              {hole.water?.map((r, i) => rect(r, WATER, `w${i}`))}
              {hole.wind?.map((w, i) =>
                rect(
                  w.rect,
                  "rgba(255,255,255,0.22)",
                  `v${i}`,
                  windArrow(w.ax, w.ay)
                )
              )}
              {disc(hole.hole, HOLE_R, "#10240f", "hole", "#ffffff")}
              <Text
                style={[
                  styles.flag,
                  {
                    fontSize: px(0.085),
                    left: px(hole.hole[0] - 0.012),
                    lineHeight: px(0.11),
                    top: px(hole.hole[1] - 0.1),
                  },
                ]}
              >
                🚩
              </Text>
              {hole.portals?.flatMap(({ a, b }, i) => [
                disc(a, PORTAL_R, "#2b2140", `pa${i}`, "#c9a0ff"),
                disc(b, PORTAL_R, "#2b2140", `pb${i}`, "#c9a0ff"),
              ])}
              {hole.walls?.map((w, i) => bar(w, WALL, `wall${i}`))}
              {hole.sliders?.map((sl, i) =>
                bar(sliderSegment(sl, golf.t), MOVER, `sl${i}`)
              )}
              {hole.spinners?.map((sp, i) =>
                bar(spinnerSegment(sp, golf.t), MOVER, `sp${i}`)
              )}
              {hole.bumpers?.map(([x, y, r], i) =>
                disc([x, y], r, BUMPER, `b${i}`, "#ffffff")
              )}
              {aim
                ? previewPath(hole, golf, aim.angle, aim.power).map((d, i) =>
                    disc([d.x, d.y], 0.009, "rgba(255,255,255,0.9)", `dot${i}`)
                  )
                : null}
              {golf.sunk
                ? null
                : disc([golf.x, golf.y], BALL_R, "#ffffff", "ball", "#4a4a4a")}
            </RNView>
          </RNView>
        ) : null}
        {phase === "won" ? (
          <RNView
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
            <Stars count={stars} size={26} />
            <RNView style={styles.buttons}>
              <Pressable
                accessibilityRole="button"
                onPress={() => startLevel(level)}
                style={[
                  styles.button,
                  styles.half,
                  { backgroundColor: theme.surface },
                ]}
              >
                <Text style={[styles.buttonText, { color: theme.text }]}>
                  {t("playAgain")}
                </Text>
              </Pressable>
              {nextId > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => startLevel(nextId)}
                  style={[
                    styles.button,
                    styles.half,
                    { backgroundColor: theme.tint },
                  ]}
                >
                  <Text style={[styles.buttonText, { color: theme.onTint }]}>
                    {t("nextLevel")}
                  </Text>
                </Pressable>
              ) : null}
            </RNView>
          </RNView>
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
  bar: { position: "absolute" },
  button: {
    alignItems: "center",
    alignSelf: "stretch",
    borderRadius: Radius.button,
    paddingVertical: Spacing.md,
  },
  buttons: { flexDirection: "row", gap: Spacing.sm },
  buttonText: { ...TextStyle.buttonSecondary, textAlign: "center" },
  desc: { ...TextStyle.hint, lineHeight: 20, textAlign: "center" },
  disc: { position: "absolute" },
  field: {
    backgroundColor: TURF,
    borderColor: WALL,
    borderRadius: 4,
    outlineColor: WALL,
    outlineStyle: "solid",
    outlineWidth: 4,
    overflow: "hidden",
    userSelect: "none",
  },
  fieldArea: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    margin: 4,
  },
  flag: { position: "absolute" },
  half: { flex: 1 },
  hint: { ...TextStyle.hint, minHeight: 20, textAlign: "center" },
  levelBtn: {
    alignItems: "center",
    borderRadius: Radius.md,
    borderWidth: 1.5,
    height: 58,
    justifyContent: "center",
    width: 58,
  },
  levelGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    justifyContent: "center",
    paddingBottom: Spacing.lg,
  },
  levelText: { fontSize: FontSize.lg, fontWeight: FontWeight.black },
  link: {
    alignSelf: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  linkText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  menu: {
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
    justifyContent: "center",
    padding: Spacing.xl,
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
  root: { flex: 1, gap: Spacing.sm, padding: Spacing.md },
  section: { ...TextStyle.statLabel },
  stars: { flexDirection: "row", gap: 2 },
  stat: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  stats: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  title: {
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
  topBar: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  wonTitle: { fontSize: FontSize.xl, fontWeight: FontWeight.black },
  zone: {
    alignItems: "center",
    borderRadius: 6,
    justifyContent: "center",
    position: "absolute",
  },
  zoneText: {
    color: "rgba(255,255,255,0.85)",
    fontWeight: FontWeight.black,
    letterSpacing: 6,
  },
});
