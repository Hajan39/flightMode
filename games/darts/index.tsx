import { useEffect, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  Image,
  View as RNView,
  StyleSheet,
} from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";

import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameControls from "@/components/GameControls";
import { PlayerScoreStrip, TurnBanner } from "@/components/multiplayer";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import { useVersus } from "@/components/versus/useVersus";
import VersusMenu, { type Opponent } from "@/components/versus/VersusMenu";
import VersusResult from "@/components/versus/VersusResult";
import Colors from "@/constants/Colors";
import { dragSurface } from "@/constants/dragSurface";
import { GAME_LOOKS, ON_LOOK } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";

import Dart, { DART_SIZE } from "./Dart";
import {
  botThrow,
  DARTS_PER_TURN,
  type DartsState,
  gauss,
  hitAt,
  isBust,
  newDarts,
  nextTurn,
  type Point,
  sway,
  throwDart,
  turnOver,
} from "./logic";

const BOARD = require("./board.png");
/** Radius of the double ring as a share of half the picture. */
const BOARD_R = 0.8;
/** The aim sits this far above the finger, so the finger never covers it. */
const LIFT_PX = 64;
/** Shorter touches are taps, not throws. */
const MIN_HOLD_MS = 180;
const FRAME_MS = 16;
const BOT_THROW_MS = 850;
const TURN_PAUSE_MS = 1500;
/** Nobody hits exactly where they aim. */
const HAND_SPREAD = 0.012;
const AIM = "#ff5d3a";
const LOOK = GAME_LOOKS.darts;

interface Hold {
  /** Page position of the board's corner. */
  origin: Point;
  phase: number;
  since: number;
  x: number;
  y: number;
}

export default function DartsGame() {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const haptic = useHaptic();
  const versus = useVersus("darts");
  const { begin, bot, opponent, outcome, players, turnLabel } = versus;

  const [game, setGame] = useState<DartsState>(newDarts);
  const [stuck, setStuck] = useState<readonly Point[]>([]);
  const [aim, setAim] = useState<Point | null>(null);
  const [area, setArea] = useState<{ h: number; w: number } | null>(null);
  const holdRef = useRef<Hold | null>(null);

  const size = area ? Math.min(area.w, area.h - LIFT_PX / 2, 560) : 0;
  const radius = (size / 2) * BOARD_R;
  const over = turnOver(game);
  const myTurn = !(over || (bot && game.turn === 1));

  const start = (next: Opponent | null) => {
    holdRef.current = null;
    setAim(null);
    setStuck([]);
    setGame(newDarts());
    begin(next);
  };

  const land = (at: Point) => {
    const next = throwDart(game, hitAt(at));
    if (next === game) {
      return;
    }
    haptic.tap();
    setStuck([...stuck, at]);
    setGame(next);
    if (next.winner !== null) {
      versus.finish(next.winner);
    } else if (isBust(next)) {
      haptic.error();
    }
  };

  /* The computer throws and turns change by themselves. */
  const step = () => {
    if (over) {
      setStuck([]);
      setGame(nextTurn(game));
    } else if (bot) {
      land(botThrow(game.left[1], bot, Math.random));
    }
  };
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  const waits = opponent !== null && outcome === null && !myTurn;
  const darts = game.darts.length;
  useEffect(() => {
    if (!waits) {
      return;
    }
    // `darts` is a dependency on purpose: every throw starts a new wait.
    const pause = over || darts < 0 ? TURN_PAUSE_MS : BOT_THROW_MS;
    const timer = setTimeout(() => stepRef.current(), pause);
    return () => clearTimeout(timer);
  }, [waits, over, darts]);

  /* ------------------------------------------------------------- aiming */

  const aimNow = (hold: Hold): Point => {
    const drift = sway((Date.now() - hold.since) / 1000, hold.phase);
    return { x: hold.x + drift.x, y: hold.y + drift.y };
  };

  const follow = (e: GestureResponderEvent) => {
    const hold = holdRef.current;
    if (!hold) {
      return;
    }
    const { pageX, pageY } = e.nativeEvent;
    hold.x = (pageX - hold.origin.x - size / 2) / radius;
    hold.y = (pageY - hold.origin.y - LIFT_PX - size / 2) / radius;
    setAim(aimNow(hold));
  };

  const grant = (e: GestureResponderEvent) => {
    if (!myTurn) {
      return;
    }
    const { locationX, locationY, pageX, pageY } = e.nativeEvent;
    holdRef.current = {
      origin: { x: pageX - locationX, y: pageY - locationY },
      phase: Math.random() * 2 * Math.PI,
      since: Date.now(),
      x: 0,
      y: 0,
    };
    follow(e);
  };

  const release = () => {
    const hold = holdRef.current;
    holdRef.current = null;
    setAim(null);
    if (!hold || Date.now() - hold.since < MIN_HOLD_MS) {
      return;
    }
    const at = aimNow(hold);
    land({
      x: at.x + HAND_SPREAD * gauss(Math.random),
      y: at.y + HAND_SPREAD * gauss(Math.random),
    });
  };

  const aiming = aim !== null;
  useEffect(() => {
    if (!aiming) {
      return;
    }
    const id = setInterval(() => {
      const hold = holdRef.current;
      if (hold) {
        const drift = sway((Date.now() - hold.since) / 1000, hold.phase);
        setAim({ x: hold.x + drift.x, y: hold.y + drift.y });
      }
    }, FRAME_MS);
    return () => clearInterval(id);
  }, [aiming]);

  if (opponent === null) {
    return (
      <VersusMenu
        art={<Art />}
        description={t("gameDartsDescription")}
        look={LOOK}
        onStart={start}
        title={t("gameDartsName")}
      />
    );
  }

  const place = (p: Point) => ({
    left: size / 2 + p.x * radius,
    top: size / 2 + p.y * radius,
  });
  let hint = t("dtAim");
  if (isBust(game)) {
    hint = t("dtBust");
  } else if (bot && game.turn === 1) {
    hint = turnLabel(1);
  }

  return (
    <A11yOverlayScope>
      <View style={styles.screen}>
        <A11yOverlayContent style={styles.root}>
          <RNView style={styles.topRow}>
            <TurnBanner
              compact
              label={turnLabel(game.turn)}
              player={players[game.turn]}
            />
            <GameControls onReset={() => start(opponent)} />
          </RNView>
          <PlayerScoreStrip
            activeIndex={game.turn}
            players={players}
            scores={[...game.left]}
          />
          <RNView style={styles.slots}>
            {Array.from({ length: DARTS_PER_TURN }, (_, i) => (
              <RNView
                key={`dart-${i + 1}`}
                style={[
                  styles.slot,
                  game.darts[i]
                    ? { backgroundColor: LOOK.color, borderColor: LOOK.edge }
                    : {
                        backgroundColor: theme.card,
                        borderColor: theme.border,
                      },
                ]}
              >
                <Text
                  style={[
                    styles.slotText,
                    game.darts[i] ? { color: ON_LOOK } : null,
                  ]}
                >
                  {game.darts[i]?.label ?? "·"}
                </Text>
              </RNView>
            ))}
          </RNView>

          <RNView
            onLayout={(e) =>
              setArea({
                h: e.nativeEvent.layout.height,
                w: e.nativeEvent.layout.width,
              })
            }
            style={styles.area}
          >
            {size > 0 ? (
              <RNView
                accessibilityLabel={t("gameDartsName")}
                onResponderGrant={grant}
                onResponderMove={follow}
                onResponderRelease={release}
                onResponderTerminate={() => {
                  holdRef.current = null;
                  setAim(null);
                }}
                onResponderTerminationRequest={() => false}
                onStartShouldSetResponder={() => myTurn}
                // Room below the board: the finger is lower than the aim.
                style={[
                  dragSurface,
                  { height: size + LIFT_PX / 2, width: size },
                ]}
                testID="dartboard"
              >
                <RNView pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <Image source={BOARD} style={{ height: size, width: size }} />
                  {stuck.map((p, i) => (
                    <Animated.View
                      entering={ZoomIn.duration(120)}
                      key={`stuck-${i + 1}`}
                      style={[styles.dart, place(p)]}
                    >
                      <Dart color={players[game.turn].color} />
                    </Animated.View>
                  ))}
                  {aim ? (
                    <RNView style={[styles.aim, place(aim)]}>
                      <RNView style={styles.aimAcross} />
                      <RNView style={styles.aimDown} />
                    </RNView>
                  ) : null}
                </RNView>
              </RNView>
            ) : null}
          </RNView>

          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.hint,
              { color: isBust(game) ? theme.danger : theme.mutedText },
            ]}
          >
            {hint}
          </Text>
        </A11yOverlayContent>
        <VersusResult
          look={LOOK}
          onRematch={() => start(opponent)}
          versus={versus}
        />
      </View>
    </A11yOverlayScope>
  );
}

function Art() {
  return (
    <RNView style={styles.art}>
      <Image source={BOARD} style={styles.art} />
      <RNView style={styles.artDart}>
        <Dart color="#ffd54f" />
      </RNView>
    </RNView>
  );
}

const styles = StyleSheet.create({
  aim: {
    alignItems: "center",
    borderColor: "#ffffff",
    borderRadius: 18,
    borderWidth: 3,
    height: 36,
    justifyContent: "center",
    marginLeft: -18,
    marginTop: -18,
    outlineColor: "#000000",
    outlineStyle: "solid",
    outlineWidth: 1,
    position: "absolute",
    width: 36,
  },
  aimAcross: {
    backgroundColor: AIM,
    height: 2,
    position: "absolute",
    width: 22,
  },
  aimDown: {
    backgroundColor: AIM,
    height: 22,
    position: "absolute",
    width: 2,
  },
  area: { alignItems: "center", flex: 1, justifyContent: "center" },
  art: { height: 124, width: 124 },
  artDart: { left: 62, position: "absolute", top: 18 },
  dart: {
    marginLeft: -DART_SIZE / 2,
    marginTop: -DART_SIZE / 2,
    position: "absolute",
  },
  hint: { ...TextStyle.hint, minHeight: 20, textAlign: "center" },
  root: { flex: 1, gap: Spacing.sm, padding: Spacing.sm },
  screen: { flex: 1 },
  slot: {
    alignItems: "center",
    borderRadius: Radius.md,
    borderWidth: 1,
    minWidth: 64,
    paddingVertical: Spacing.xs,
  },
  slots: { flexDirection: "row", gap: Spacing.sm, justifyContent: "center" },
  slotText: { fontSize: FontSize.lg, fontWeight: FontWeight.black },
  topRow: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
});
