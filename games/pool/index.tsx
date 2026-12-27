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
import { PlayerScoreStrip, TurnBanner } from "@/components/multiplayer";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import { useVersus } from "@/components/versus/useVersus";
import VersusMenu, {
  type Opponent,
  VersusButton,
} from "@/components/versus/VersusMenu";
import VersusResult from "@/components/versus/VersusResult";
import Colors from "@/constants/Colors";
import { dragSurface } from "@/constants/dragSurface";
import { Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";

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

const CLOTH = "#1f7a55";
const RAIL = "#5b3a1e";
const LINE = "rgba(255,255,255,0.85)";
/** Ball 0 is white, then the usual colours of 1–9. */
const BALL_COLORS = [
  "#ffffff",
  "#f2c230",
  "#2255b8",
  "#cf2f2f",
  "#6b3fa0",
  "#e8781e",
  "#0f5d3a",
  "#7a1f2b",
  "#1b1b1f",
  "#e0b400",
];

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
        description={t("gamePoolDescription")}
        onStart={start}
        title={t("gamePoolName")}
      >
        <VersusButton label={t("plSolo")} onPress={() => start("solo")} />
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
    style: object,
    label?: string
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
    >
      {label ? (
        <Text
          allowFontScaling={false}
          style={[
            styles.ballText,
            { fontSize: px(r * 1.05), lineHeight: px(r * 1.3) },
          ]}
        >
          {label}
        </Text>
      ) : null}
    </RNView>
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
                <RNView
                  pointerEvents="none"
                  style={[
                    styles.cloth,
                    { height: px(TABLE_H), width: px(TABLE_W) },
                  ]}
                >
                  {POCKETS.map(([x, y]) =>
                    disc(x, y, POCKET_R, `pocket${x}/${y}`, styles.pocket)
                  )}
                  {aim ? renderAim(aim) : null}
                  {table.map((b, i) =>
                    b.potted
                      ? null
                      : disc(
                          b.x,
                          b.y,
                          BALL_R,
                          `ball${i + 0}`,
                          {
                            backgroundColor: BALL_COLORS[i],
                            borderColor: "rgba(0,0,0,0.45)",
                            borderWidth: 1,
                          },
                          i === 0 ? undefined : String(i)
                        )
                  )}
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
            onRematch={() => start(mode)}
            unit="mpPoints"
            versus={versus}
          />
        )}
      </View>
    </A11yOverlayScope>
  );
}

const styles = StyleSheet.create({
  area: { alignItems: "center", flex: 1, justifyContent: "center" },
  ballText: {
    color: "#ffffff",
    fontWeight: FontWeight.black,
    textAlign: "center",
    textShadowColor: "#000000",
    textShadowOffset: { height: 0, width: 0 },
    textShadowRadius: 2,
  },
  cloth: { backgroundColor: CLOTH },
  disc: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  ghost: { borderColor: LINE, borderWidth: 1.5 },
  hint: { ...TextStyle.hint, minHeight: 20, textAlign: "center" },
  line: { backgroundColor: LINE, height: 2, position: "absolute" },
  pocket: { backgroundColor: "#0b0f0d" },
  rail: {
    backgroundColor: RAIL,
    borderRadius: 14,
    overflow: "hidden", // trims the pockets to the frame
    padding: RAIL_PX,
  },
  root: { flex: 1, gap: Spacing.sm, padding: Spacing.sm },
  screen: { flex: 1 },
  soloStats: { flex: 1, flexDirection: "row", gap: Spacing.lg },
  stat: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  topRow: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
});
