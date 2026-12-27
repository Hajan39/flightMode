import { useRef } from "react";
import {
  type GestureResponderEvent,
  Image,
  type LayoutChangeEvent,
  View as RNView,
  StyleSheet,
} from "react-native";
import { dragSurface } from "@/constants/dragSurface";

import {
  type Camera,
  clampCamera,
  MAP_ASPECT,
  type Point,
  TILES,
  toMap,
  toScreen,
  type ViewSize,
  zoomAt,
} from "./logic";

const WITH_BORDERS = [
  require("./map/borders-0.png"),
  require("./map/borders-1.png"),
  require("./map/borders-2.png"),
  require("./map/borders-3.png"),
];
const PLAIN = [
  require("./map/plain-0.png"),
  require("./map/plain-1.png"),
  require("./map/plain-2.png"),
  require("./map/plain-3.png"),
];
const OCEAN = "#4f93bb";
/** Movement (dp) that turns a tap into a drag. */
const DRAG_SLOP = 8;

export const GUESS_COLOR = "#c62828";
export const TARGET_COLOR = "#1b7a35";

interface Props {
  borders: boolean;
  camera: Camera | null;
  guess: Point | null;
  onCamera: (camera: Camera) => void;
  onLayout: (size: ViewSize) => void;
  /** Tapped point in map units. */
  onPick: (point: Point) => void;
  target: Point | null;
  view: ViewSize | null;
}

interface Gesture {
  camera: Camera;
  moved: boolean;
  /** Page position of the map's corner, to place the touches. */
  origin: Point;
  /** Finger distance and centre when the second finger came down. */
  pinch: { center: Point; distance: number } | null;
  start: Point;
}

/** The bundled world map: drag to move, pinch to zoom, tap to put the pin. */
export default function WorldMap({
  borders,
  camera,
  guess,
  onCamera,
  onLayout,
  onPick,
  target,
  view,
}: Props) {
  const gesture = useRef<Gesture | null>(null);

  const fingers = (e: GestureResponderEvent, origin: Point) =>
    (e.nativeEvent.touches ?? []).map((touch) => ({
      x: touch.pageX - origin.x,
      y: touch.pageY - origin.y,
    }));

  const grant = (e: GestureResponderEvent) => {
    if (!camera) {
      return;
    }
    const { locationX, locationY, pageX, pageY } = e.nativeEvent;
    gesture.current = {
      camera,
      moved: false,
      origin: { x: pageX - locationX, y: pageY - locationY },
      pinch: null,
      start: { x: locationX, y: locationY },
    };
  };

  const move = (e: GestureResponderEvent) => {
    const g = gesture.current;
    if (!(g && camera && view)) {
      return;
    }
    const [a, b] = fingers(e, g.origin);
    if (a && b) {
      const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      if (g.pinch) {
        // Move with the fingers' centre, then zoom around it.
        const shifted = {
          ...g.camera,
          x: g.camera.x - (center.x - g.pinch.center.x) / g.camera.scale,
          y: g.camera.y - (center.y - g.pinch.center.y) / g.camera.scale,
        };
        onCamera(zoomAt(shifted, view, center, distance / g.pinch.distance));
      } else {
        g.camera = camera;
        g.pinch = { center, distance };
      }
      g.moved = true;
      return;
    }
    const at = {
      x: e.nativeEvent.pageX - g.origin.x,
      y: e.nativeEvent.pageY - g.origin.y,
    };
    if (g.pinch) {
      // One finger left: go on dragging from here.
      g.pinch = null;
      g.camera = camera;
      g.start = at;
      return;
    }
    const dx = at.x - g.start.x;
    const dy = at.y - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) < DRAG_SLOP) {
      return;
    }
    g.moved = true;
    onCamera(
      clampCamera(
        {
          scale: g.camera.scale,
          x: g.camera.x - dx / g.camera.scale,
          y: g.camera.y - dy / g.camera.scale,
        },
        view
      )
    );
  };

  const release = () => {
    const g = gesture.current;
    gesture.current = null;
    if (g && !g.moved && camera && view) {
      onPick(toMap(g.start, camera, view));
    }
  };

  const layout = (e: LayoutChangeEvent) => {
    const { height, width } = e.nativeEvent.layout;
    if (height > 0 && width > 0) {
      onLayout({ h: height, w: width });
    }
  };

  const guessAt = guess && camera && view && toScreen(guess, camera, view);
  const targetAt = target && camera && view && toScreen(target, camera, view);
  const corner = camera && view && toScreen({ x: 0, y: 0 }, camera, view);

  return (
    <RNView
      onLayout={layout}
      onResponderGrant={grant}
      onResponderMove={move}
      onResponderRelease={release}
      onResponderTerminate={() => {
        gesture.current = null;
      }}
      onResponderTerminationRequest={() => false}
      onStartShouldSetResponder={() => true}
      style={[styles.map, dragSurface]}
      testID="world-map"
    >
      <RNView pointerEvents="none" style={StyleSheet.absoluteFill}>
        {corner && camera
          ? (borders ? WITH_BORDERS : PLAIN).map((source, i) => (
              <Image
                fadeDuration={0}
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed tiles
                key={i}
                resizeMethod="scale"
                resizeMode="stretch"
                source={source}
                style={{
                  height: camera.scale * MAP_ASPECT,
                  left: corner.x + (i * camera.scale) / TILES,
                  position: "absolute",
                  top: corner.y,
                  // Overlap a hair so no seam shows between tiles.
                  width: camera.scale / TILES + 0.5,
                }}
              />
            ))
          : null}
        {guessAt && targetAt ? <Line from={guessAt} to={targetAt} /> : null}
        {targetAt ? <Pin at={targetAt} color={TARGET_COLOR} /> : null}
        {guessAt ? <Pin at={guessAt} color={GUESS_COLOR} /> : null}
      </RNView>
    </RNView>
  );
}

function Line({ from, to }: { from: Point; to: Point }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return (
    <RNView
      style={[
        styles.line,
        {
          left: (from.x + to.x - length) / 2,
          top: (from.y + to.y) / 2 - 1,
          transform: [
            { rotate: `${Math.atan2(to.y - from.y, to.x - from.x)}rad` },
          ],
          width: length,
        },
      ]}
    />
  );
}

/** A dot exactly on the place, with a ring so it shows on land and sea. */
function Pin({ at, color }: { at: Point; color: string }) {
  return (
    <RNView
      style={[
        styles.pin,
        { backgroundColor: color, left: at.x - 9, top: at.y - 9 },
      ]}
    >
      <RNView style={styles.pinDot} />
    </RNView>
  );
}

const styles = StyleSheet.create({
  line: { backgroundColor: "#11181c", height: 2, position: "absolute" },
  map: {
    backgroundColor: OCEAN,
    flex: 1,
    overflow: "hidden",
    userSelect: "none",
  },
  pin: {
    alignItems: "center",
    borderColor: "#ffffff",
    borderRadius: 9,
    borderWidth: 2,
    height: 18,
    justifyContent: "center",
    position: "absolute",
    width: 18,
  },
  pinDot: {
    backgroundColor: "#ffffff",
    borderRadius: 2,
    height: 4,
    width: 4,
  },
});
