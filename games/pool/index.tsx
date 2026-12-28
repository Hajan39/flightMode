import { useEffect, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  View as RNView,
  StyleSheet,
} from "react-native";

import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameControls from "@/components/GameControls";
import GameResult from "@/components/GameResult";
import LookButton from "@/components/LookButton";
import { PlayerScoreStrip, TurnBanner } from "@/components/multiplayer";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import { useVersus } from "@/components/versus/useVersus";
import VersusMenu, { type Opponent } from "@/components/versus/VersusMenu";
import VersusResult from "@/components/versus/VersusResult";
import Colors from "@/constants/Colors";
import { dragSurface } from "@/constants/dragSurface";
import { GAME_LOOKS } from "@/constants/GameLooks";
import { Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";

import Ball from "./Ball";
import {
  advance,
  BALL_R,
  ballsLeft,
  botShot,
  endShot,
  isMoving,
  newMatch,
  newTable,
  POCKET_R,
  POCKETS,
  type PoolMatch,
  preview,
  respotCue,
  type Shot,
  STEP_S,
  shoot,
  soloScore,
  TABLE_H,
  TABLE_W,
  type Table,
  WIN_COUNT,
} from "./logic";

const GAME_ID = "pool";
const FRAME_MS = 16;
/** At most this many simulation steps per frame (after a stall). */
const MAX_STEPS = 24;
/** Drag of this length (table widths) is full power. */
const FULL_DRAG = 0.55;
/** Shorter drags cancel the shot. */
const MIN_DRAG = 0.04;
const BOT_AIM_MS = 900;
const RAIL_PX = 12;

/** Rubber edge between the rail and the cloth (part of RAIL_PX). */
const CUSHION_PX = 3;

const CLOTH = "#1fa06a";
const CUSHION = "#126b45";
const RAIL = "#8a4a22";
/** Length of the cue stick in table widths. */
const STICK = 0.7;
const LINE = "rgba(255,255,255,0.85)";
/** Marks on the rail, as shares of the table's sides. */
const SIDE_MARKS = [0.125, 0.25, 0.375, 0.625, 0.75, 0.875];
const END_MARKS = [0.25, 0.5, 0.75];
const LOOK = GAME_LOOKS.pool;

type Mode = Opponent | "solo";

export default function PoolGame() {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const haptic = useHaptic();
  const updateProgress = useGameStore((s) => s.updateProgress);
  const versus = useVersus(GAME_ID);
  const { begin, bot, outcome, players, turnLabel } = versus;

  const [mode, setMode] = useState<Mode | null>(null);
  const [table, setTable] = useState<Table>(() => newTable());
  const [match, setMatch] = useState<PoolMatch>(newMatch);
  const [rolling, setRolling] = useState(false);
  const [scratch, setScratch] = useState(false);
  const [aim, setAim] = useState<Shot | null>(null);
  const [soloResult, setSoloResult] = useState<GameProgressUpdate | null>(null);
  const [area, setArea] = useState<{ h: number; w: number } | null>(null);

  // The simulation runs in refs; state only mirrors it for drawing.
  const tableRef = useRef(table);
  const pottedRef = useRef<number[]>([]);
  const frameAt = useRef(0);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const solo = mode === "solo";
  const over = outcome !== null || soloResult !== null;
  const botsTurn = bot !== null && match.turn === 1 && !(rolling || over);
  const canShoot = !(rolling || over || botsTurn);

  const apply = (next: Table) => {
    tableRef.current = next;
    setTable(next);
  };

  const start = (next: Mode | null) => {
    apply(newTable());
    setMatch(newMatch());
    setRolling(false);
    setScratch(false);
    setAim(null);
    setSoloResult(null);
    dragRef.current = null;
    setMode(next);
    begin(next === "solo" ? null : next);
  };

  const strike = ({ angle, power }: Shot) => {
    haptic.tap();
    pottedRef.current = [];
    setAim(null);
    setScratch(false);
    apply(shoot(tableRef.current, angle, power));
    frameAt.current = Date.now();
    setRolling(true);
  };

  const settle = () => {
    const potted = pottedRef.current;
    const next = endShot(match, potted, solo);
    setRolling(false);
    setMatch(next);
    setScratch(potted.includes(0));
    apply(respotCue(tableRef.current));
    if (potted.includes(0)) {
      haptic.error();
    }
    if (solo && ballsLeft(tableRef.current) === 0) {
      setSoloResult(
        updateProgress(GAME_ID, soloScore(next.shots), { won: true })
      );
      return;
    }
    const winner = next.points.findIndex((n) => n >= WIN_COUNT);
    if (!solo && winner >= 0) {
      versus.finish(winner as 0 | 1, { scores: next.points });
    }
  };

  const frame = () => {
    const now = Date.now();
    const steps = Math.min(
      MAX_STEPS,
      Math.max(0, Math.round((now - frameAt.current) / 1000 / STEP_S))
    );
    frameAt.current = now;
    const { events, table: next } = advance(tableRef.current, steps);
    apply(next);
    if (events.potted.length > 0) {
      haptic.success();
      pottedRef.current = [...pottedRef.current, ...events.potted];
    }
    if (!isMoving(next)) {
      settle();
    }
  };
  const frameRef = useRef(frame);
  useEffect(() => {
    frameRef.current = frame;
  });
  useEffect(() => {
    if (!rolling) {
      return;
    }
    // A late tick after the balls stopped must not book the shot twice.
    let done = false;
    const id = setInterval(() => {
      if (!done) {
        frameRef.current();
        done = !isMoving(tableRef.current);
      }
    }, FRAME_MS);
    return () => clearInterval(id);
  }, [rolling]);

  /* The computer shows its aim for a moment, then shoots. */
  const planBot = () =>
    bot ? botShot(tableRef.current, bot, Math.random) : null;
  const botRef = useRef({ planBot, strike });
  useEffect(() => {
    botRef.current = { planBot, strike };
  });
  useEffect(() => {
    if (!botsTurn) {
      return;
    }
    const shot = botRef.current.planBot();
    setAim(shot);
    const timer = setTimeout(() => {
      if (shot) {
        botRef.current.strike(shot);
      }
    }, BOT_AIM_MS);
    return () => clearTimeout(timer);
  }, [botsTurn]);

  if (mode === null) {
    return (
      <VersusMenu
        art={<Art />}
        description={t("gamePoolDescription")}
        look={LOOK}
        onStart={start}
        title={t("gamePoolName")}
      >
        <LookButton
          icon="person"
          label={t("plSolo")}
          look={LOOK}
          onPress={() => start("solo")}
        />
      </VersusMenu>
    );
  }

  /* -------------------------------------------------------------- aiming */

  const scale = area
    ? Math.min(
        (area.w - 2 * RAIL_PX) / TABLE_W,
        (area.h - 2 * RAIL_PX) / TABLE_H
      )
    : 0;
  const px = (v: number) => v * scale;

  const dragTo = (e: GestureResponderEvent) => {
    const from = dragRef.current;
    if (!(from && canShoot)) {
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

  const release = () => {
    const dragged = dragRef.current !== null;
    dragRef.current = null;
    if (dragged && aim && canShoot) {
      strike(aim);
    }
  };

  const disc = (
    x: number,
    y: number,
    r: number,
    key: string,
    style: object
  ) => (
    <RNView
      key={key}
      style={[
        styles.disc,
        {
          borderRadius: px(r),
          height: px(2 * r),
          left: px(x - r),
          top: px(y - r),
          width: px(2 * r),
        },
        style,
      ]}
    />
  );
  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    key: string
  ) => {
    const length = Math.hypot(x2 - x1, y2 - y1);
    return (
      <RNView
        key={key}
        style={[
          styles.line,
          {
            left: px((x1 + x2 - length) / 2),
            top: px((y1 + y2) / 2) - 1,
            transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }],
            width: px(length),
          },
        ]}
      />
    );
  };
  /** The cue stick, pulled back further for a harder shot. */
  const renderStick = (shot: Shot) => {
    const [cue] = table;
    const back = BALL_R * 1.4 + shot.power * 0.14 + STICK / 2;
    const x = cue.x - Math.cos(shot.angle) * back;
    const y = cue.y - Math.sin(shot.angle) * back;
    return (
      <RNView
        style={[
          styles.stick,
          {
            left: px(x - STICK / 2),
            top: px(y) - 3,
            transform: [{ rotate: `${shot.angle}rad` }],
            width: px(STICK),
          },
        ]}
      >
        <RNView style={styles.stickTip} />
      </RNView>
    );
  };
  const renderAim = (shot: Shot) => {
    const [cue] = table;
    const p = preview(table, shot.angle);
    return [
      line(cue.x, cue.y, p.x, p.y, "path"),
      disc(p.x, p.y, BALL_R, "ghost", styles.ghost),
      p.target
        ? line(
            p.target.x,
            p.target.y,
            p.target.x + p.target.dx * 0.22,
            p.target.y + p.target.dy * 0.22,
            "target"
          )
        : null,
    ];
  };

  let hint = t("mgAim");
  if (over || rolling) {
    hint = "";
  } else if (botsTurn) {
    hint = turnLabel(1);
  } else if (aim) {
    hint = `${Math.round(aim.power * 100)} %`;
  } else if (scratch) {
    hint = t(solo ? "plScratchSolo" : "plScratch");
  }

  return (
    <A11yOverlayScope>
      <View style={styles.screen}>
        <A11yOverlayContent style={styles.root}>
          <RNView style={styles.topRow}>
            {solo ? (
              <RNView style={styles.soloStats}>
                <Text style={styles.stat}>
                  {t("plShots", { count: match.shots })}
                </Text>
                <Text style={[styles.stat, { color: theme.mutedText }]}>
                  {t("plLeft", { count: ballsLeft(table) })}
                </Text>
              </RNView>
            ) : (
              <TurnBanner
                compact
                label={turnLabel(match.turn)}
                player={players[match.turn]}
              />
            )}
            <GameControls onReset={() => start(mode)} />
          </RNView>
          {solo ? null : (
            <PlayerScoreStrip
              activeIndex={match.turn}
              format={(n) => `${n}/${WIN_COUNT}`}
              players={players}
              scores={[...match.points]}
            />
          )}

          <RNView
            onLayout={(e) =>
              setArea({
                h: e.nativeEvent.layout.height,
                w: e.nativeEvent.layout.width,
              })
            }
            style={styles.area}
          >
            {scale > 0 ? (
              <RNView
                accessibilityLabel={t("gamePoolName")}
                onResponderGrant={(e) => {
                  dragRef.current = {
                    x: e.nativeEvent.pageX,
                    y: e.nativeEvent.pageY,
                  };
                }}
                onResponderMove={dragTo}
                onResponderRelease={release}
                onResponderTerminate={() => {
                  dragRef.current = null;
                  setAim(null);
                }}
                onResponderTerminationRequest={() => false}
                onStartShouldSetResponder={() => canShoot}
                style={[styles.rail, dragSurface]}
                testID="pool-table"
              >
                {SIDE_MARKS.flatMap((m) => [
                  <RNView
                    key={`left${m}`}
                    style={[
                      styles.mark,
                      { left: 3, top: RAIL_PX + px(TABLE_H * m) - 2 },
                    ]}
                  />,
                  <RNView
                    key={`right${m}`}
                    style={[
                      styles.mark,
                      { right: 3, top: RAIL_PX + px(TABLE_H * m) - 2 },
                    ]}
                  />,
                ])}
                {END_MARKS.flatMap((m) => [
                  <RNView
                    key={`top${m}`}
                    style={[
                      styles.mark,
                      { left: RAIL_PX + px(TABLE_W * m) - 2, top: 3 },
                    ]}
                  />,
                  <RNView
                    key={`bottom${m}`}
                    style={[
                      styles.mark,
                      { bottom: 3, left: RAIL_PX + px(TABLE_W * m) - 2 },
                    ]}
                  />,
                ])}
                <RNView
                  pointerEvents="none"
                  style={[
                    styles.cloth,
                    {
                      height: px(TABLE_H) + 2 * CUSHION_PX,
                      width: px(TABLE_W) + 2 * CUSHION_PX,
                    },
                  ]}
                >
                  <RNView
                    style={[styles.spotLine, { top: px(TABLE_H * 0.75) }]}
                  />
                  {POCKETS.map(([x, y]) =>
                    disc(x, y, POCKET_R, `pocket${x}/${y}`, styles.pocket)
                  )}
                  {aim ? renderAim(aim) : null}
                  {table.map((b, i) =>
                    b.potted ? null : (
                      <RNView
                        key={`ball${i + 0}`}
                        style={[
                          styles.ball,
                          { left: px(b.x - BALL_R), top: px(b.y - BALL_R) },
                        ]}
                      >
                        <Ball n={i} size={px(2 * BALL_R)} />
                      </RNView>
                    )
                  )}
                  {aim ? renderStick(aim) : null}
                </RNView>
              </RNView>
            ) : null}
          </RNView>

          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.hint,
              { color: scratch && !aim ? theme.danger : theme.mutedText },
            ]}
          >
            {hint}
          </Text>
        </A11yOverlayContent>
        {soloResult ? (
          <GameResult
            badge={{ color: LOOK.color, icon: "trophy" }}
            best={soloResult.best}
            isNewBest={soloResult.isNewBest}
            last={soloResult.previousLast}
            onPlayAgain={() => start("solo")}
            onQuit={() => start(null)}
            score={soloResult.last}
            subtitle={t("plShots", { count: match.shots })}
            title={t("plCleared")}
          />
        ) : (
          <VersusResult
            look={LOOK}
            onRematch={() => start(mode)}
            unit="mpPoints"
            versus={versus}
          />
        )}
      </View>
    </A11yOverlayScope>
  );
}

/** Six balls racked in a triangle. */
const RACK = [
  [1, 50, 0],
  [9, 25, 40],
  [3, 75, 40],
  [4, 0, 80],
  [8, 50, 80],
  [5, 100, 80],
] as const;

function Art() {
  return (
    <RNView style={styles.art}>
      {RACK.map(([n, left, top]) => (
        <RNView key={n} style={[styles.artBall, { left, top }]}>
          <Ball n={n} size={48} />
        </RNView>
      ))}
    </RNView>
  );
}

const styles = StyleSheet.create({
  area: { alignItems: "center", flex: 1, justifyContent: "center" },
  art: { alignItems: "center", height: 124, width: 150 },
  artBall: { position: "absolute" },
  ball: { position: "absolute" },
  cloth: {
    backgroundColor: CLOTH,
    borderColor: CUSHION,
    borderWidth: CUSHION_PX,
  },
  disc: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  ghost: { borderColor: LINE, borderWidth: 1.5 },
  hint: { ...TextStyle.hint, minHeight: 20, textAlign: "center" },
  line: { backgroundColor: LINE, height: 2, position: "absolute" },
  mark: {
    backgroundColor: "#ffe2b8",
    borderRadius: 2,
    height: 4,
    position: "absolute",
    width: 4,
  },
  pocket: {
    backgroundColor: "#0b0f0d",
    borderColor: "#3c2110",
    borderWidth: 3,
  },
  rail: {
    backgroundColor: RAIL,
    borderRadius: 14,
    overflow: "hidden", // trims the pockets to the frame
    padding: RAIL_PX - CUSHION_PX,
  },
  root: { flex: 1, gap: Spacing.sm, padding: Spacing.sm },
  screen: { flex: 1 },
  soloStats: { flex: 1, flexDirection: "row", gap: Spacing.lg },
  spotLine: {
    backgroundColor: "rgba(255,255,255,0.22)",
    height: 2,
    left: 0,
    position: "absolute",
    right: 0,
  },
  stat: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  stick: {
    alignItems: "flex-end",
    backgroundColor: "#e2a55b",
    borderColor: "#6e3a17",
    borderRadius: 3,
    borderWidth: 1,
    height: 6,
    position: "absolute",
  },
  stickTip: { backgroundColor: "#dff1ff", height: 4, width: 8 },
  topRow: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
});
