import type { ReactNode } from "react";
import { View as RNView, StyleSheet } from "react-native";

import {
  BALL_R,
  FIELD_H,
  FIELD_W,
  type GolfState,
  HOLE_R,
  type Hole,
  PORTAL_R,
  previewPath,
  SLOPE_R,
  sliderSegment,
  spinnerSegment,
  WALL_R,
} from "./logic";

// Drawing of a hole. Shapes sit exactly where the physics in logic.ts has
// them; everything else (stripes, shadows, flowers) is only decoration.

type Point = readonly [number, number];
type Rect = readonly [number, number, number, number];
type Segment = readonly [number, number, number, number];

export interface World {
  /** Border of the level buttons and lines on the turf. */
  dark: string;
  flowers: readonly [string, string];
  frame: string;
  turf: string;
  turfAlt: string;
  wall: string;
  wallTop: string;
}

/** Six holes each: meadow, lagoon, night. */
export const WORLDS: readonly World[] = [
  {
    dark: "#1d5c2c",
    flowers: ["#ffffff", "#ffe066"],
    frame: "#8a4f27",
    turf: "#62bd5f",
    turfAlt: "#57b156",
    wall: "#8a4f27",
    wallTop: "#c98750",
  },
  {
    dark: "#0f5b57",
    flowers: ["#ff9e80", "#fff3c4"],
    frame: "#b5642f",
    turf: "#3dbda4",
    turfAlt: "#33b199",
    wall: "#a3532a",
    wallTop: "#f0a765",
  },
  {
    dark: "#2f2a78",
    flowers: ["#ffd54f", "#bfe3ff"],
    frame: "#33285f",
    turf: "#6d68cf",
    turfAlt: "#625cc4",
    wall: "#33285f",
    wallTop: "#a89cf0",
  },
  {
    dark: "#6b4310",
    flowers: ["#ffffff", "#ff7a59"],
    frame: "#7a3f1d",
    turf: "#c3b04a",
    turfAlt: "#b8a540",
    wall: "#7a3f1d",
    wallTop: "#c67a45",
  },
  {
    dark: "#7a2560",
    flowers: ["#ffffff", "#ffe066"],
    frame: "#5e2750",
    turf: "#cf7fc0",
    turfAlt: "#c573b6",
    wall: "#5e2750",
    wallTop: "#f3b6e6",
  },
];

const SHADOW = "rgba(0,0,0,0.24)";
const RED = "#f0433a";
const STRIPES = 10;
const PORTALS = ["#b45cff", "#ff8a3d", "#26c6da"];

/** Where flowers may grow; those too close to anything are left out. */
const FLOWER_SPOTS: readonly Point[] = [
  [0.07, 0.09],
  [0.93, 0.06],
  [0.06, 0.52],
  [0.94, 0.58],
  [0.9, 0.98],
  [0.08, 1.02],
  [0.94, 1.42],
  [0.06, 1.43],
  [0.6, 1.44],
  [0.38, 0.06],
];
/** Free space a flower needs around it. */
const FLOWER_GAP = 0.07;

function nearRect([x, y]: Point, [rx, ry, w, h]: Rect) {
  const dx = Math.max(rx - x, 0, x - rx - w);
  const dy = Math.max(ry - y, 0, y - ry - h);
  return Math.hypot(dx, dy) < FLOWER_GAP;
}

function flowersOf(hole: Hole): Point[] {
  const boxes: Rect[] = [
    ...(hole.sand ?? []),
    ...(hole.ice ?? []),
    ...(hole.water ?? []),
    ...(hole.wind ?? []).map((w) => w.rect),
    ...(hole.sliders ?? []).map((s) => s.wall).map(boxOf),
    ...(hole.walls ?? []).map(boxOf),
    ...(hole.spinners ?? []).map(
      (s): Rect => [s.x - s.len / 2, s.y - s.len / 2, s.len, s.len]
    ),
    ...[
      hole.hole,
      hole.start,
      ...(hole.bumpers ?? []).map(([x, y]): Point => [x, y]),
      ...(hole.portals ?? []).flatMap((p) => [p.a, p.b]),
    ].map(([x, y]): Rect => [x - 0.06, y - 0.06, 0.12, 0.12]),
  ];
  return FLOWER_SPOTS.filter((spot) => !boxes.some((b) => nearRect(spot, b)));
}

function boxOf([x1, y1, x2, y2]: Segment): Rect {
  return [
    Math.min(x1, x2),
    Math.min(y1, y2),
    Math.abs(x2 - x1),
    Math.abs(y2 - y1),
  ];
}

/* -------------------------------------------------------------- shapes */

interface DiscProps {
  at: Point;
  border?: string;
  borderWidth?: number;
  children?: ReactNode;
  color: string;
  r: number;
  scale: number;
}

function Disc({
  at: [x, y],
  border,
  borderWidth = 0,
  children,
  color,
  r,
  scale,
}: DiscProps) {
  return (
    <RNView
      style={[
        styles.disc,
        {
          backgroundColor: color,
          borderColor: border,
          borderRadius: r * scale,
          borderWidth: borderWidth * scale,
          height: 2 * r * scale,
          left: (x - r) * scale,
          top: (y - r) * scale,
          width: 2 * r * scale,
        },
      ]}
    >
      {children}
    </RNView>
  );
}

/** A round-ended bar along a segment. */
function Bar({
  children,
  color,
  r = WALL_R,
  scale,
  seg: [x1, y1, x2, y2],
  shift = 0,
}: {
  children?: ReactNode;
  color: string;
  r?: number;
  scale: number;
  seg: Segment;
  /** Moves the bar down (its shadow) or up. */
  shift?: number;
}) {
  const length = Math.hypot(x2 - x1, y2 - y1) + 2 * r;
  return (
    <RNView
      style={[
        styles.bar,
        {
          backgroundColor: color,
          borderRadius: r * scale,
          height: 2 * r * scale,
          left: ((x1 + x2 - length) / 2) * scale,
          top: ((y1 + y2) / 2 - r + shift) * scale,
          transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }],
          width: length * scale,
        },
      ]}
    >
      {children}
    </RNView>
  );
}

/** Red and white stripes: this one moves. */
function Candy({ length, scale }: { length: number; scale: number }) {
  const count = Math.max(3, Math.round(length / 0.05));
  return Array.from({ length: count }, (_, i) => (
    <RNView
      key={`stripe-${i + 1}`}
      style={{
        backgroundColor: i % 2 === 0 ? RED : "#ffffff",
        flex: 1,
        height: 2 * WALL_R * scale,
      }}
    />
  ));
}

function MovingBar({ scale, seg }: { scale: number; seg: Segment }) {
  const length = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
  return (
    <>
      <Bar color={SHADOW} scale={scale} seg={seg} shift={0.014} />
      <Bar color={RED} scale={scale} seg={seg}>
        <Candy length={length} scale={scale} />
      </Bar>
    </>
  );
}

function Zone({
  children,
  color,
  edge,
  rect: [x, y, w, h],
  scale,
}: {
  children?: ReactNode;
  color: string;
  edge: string;
  rect: Rect;
  scale: number;
}) {
  return (
    <RNView
      style={[
        styles.zone,
        {
          backgroundColor: color,
          borderColor: edge,
          borderRadius: 0.03 * scale,
          borderWidth: 0.009 * scale,
          height: h * scale,
          left: x * scale,
          top: y * scale,
          width: w * scale,
        },
      ]}
    >
      {children}
    </RNView>
  );
}

/**
 * Little marks spread over a zone in a shifted grid (positions in field
 * units, relative to the zone).
 */
function spread([, , w, h]: Rect, dx: number, dy: number): Point[] {
  const points: Point[] = [];
  const cols = Math.max(1, Math.floor(w / dx));
  const rows = Math.max(1, Math.floor(h / dy));
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const shift = row % 2 === 0 ? 0.32 : 0.62;
      points.push([((col + shift) * w) / cols, ((row + 0.4) * h) / rows]);
    }
  }
  return points;
}

function Marks({
  color,
  points,
  rotate = "0deg",
  scale,
  size: [w, h],
}: {
  color: string;
  points: readonly Point[];
  rotate?: string;
  scale: number;
  size: readonly [number, number];
}) {
  return points.map(([x, y]) => (
    <RNView
      key={`${x}/${y}`}
      style={[
        styles.mark,
        {
          backgroundColor: color,
          borderRadius: (h * scale) / 2,
          height: h * scale,
          left: x * scale,
          top: y * scale,
          transform: [{ rotate }],
          width: w * scale,
        },
      ]}
    />
  ));
}

/** An arrow pointing right, made of three bars. */
function Arrow({ scale }: { scale: number }) {
  const bar = {
    borderRadius: 0.006 * scale,
    height: 0.012 * scale,
    width: 0.045 * scale,
  };
  return (
    <RNView style={{ height: 0.06 * scale, width: 0.045 * scale }}>
      <RNView
        style={[
          styles.windBar,
          bar,
          {
            left: -0.035 * scale,
            top: 0.024 * scale,
            width: 0.075 * scale,
          },
        ]}
      />
      <RNView
        style={[
          styles.windBar,
          bar,
          { top: 0.01 * scale, transform: [{ rotate: "42deg" }] },
        ]}
      />
      <RNView
        style={[
          styles.windBar,
          bar,
          { top: 0.038 * scale, transform: [{ rotate: "-42deg" }] },
        ]}
      />
    </RNView>
  );
}

function Wind({
  ax,
  ay,
  rect,
  scale,
}: {
  ax: number;
  ay: number;
  rect: Rect;
  scale: number;
}) {
  const angle = Math.atan2(ay, ax);
  return (
    <Zone
      color="rgba(255,255,255,0.2)"
      edge="rgba(255,255,255,0.35)"
      rect={rect}
      scale={scale}
    >
      {spread(rect, 0.17, 0.12).map(([x, y]) => (
        <RNView
          key={`${x}/${y}`}
          style={[
            styles.mark,
            {
              left: (x - 0.02) * scale,
              top: (y - 0.02) * scale,
              transform: [{ rotate: `${angle}rad` }],
            },
          ]}
        >
          <Arrow scale={scale} />
        </RNView>
      ))}
    </Zone>
  );
}

function Flower({
  at: [x, y],
  color,
  scale,
}: {
  at: Point;
  color: string;
  scale: number;
}) {
  return (
    <>
      {[
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ].map(([dx, dy]) => (
        <Disc
          at={[x + dx * 0.009, y + dy * 0.009]}
          color={color}
          key={`${dx}/${dy}`}
          r={0.008}
          scale={scale}
        />
      ))}
      <Disc at={[x, y]} color="#ff8f3d" r={0.006} scale={scale} />
    </>
  );
}

/* --------------------------------------------------------------- layers */

/** Everything on a hole that never moves. */
export function Ground({
  hole,
  scale,
  world,
}: {
  hole: Hole;
  scale: number;
  world: World;
}) {
  const [hx, hy] = hole.hole;
  const [sx, sy] = hole.start;
  return (
    <>
      {Array.from({ length: STRIPES }, (_, i) =>
        i % 2 === 0 ? (
          <RNView
            key={`mown-${i + 1}`}
            style={[
              styles.mark,
              {
                backgroundColor: world.turfAlt,
                height: (FIELD_H / STRIPES) * scale + 1,
                top: ((i * FIELD_H) / STRIPES) * scale,
                width: FIELD_W * scale,
              },
            ]}
          />
        ) : null
      )}
      {flowersOf(hole).map((at, i) => (
        <Flower
          at={at}
          color={world.flowers[i % 2]}
          key={at.join("/")}
          scale={scale}
        />
      ))}
      {hole.ice?.map((r) => (
        <Zone
          color="#d9f3ff"
          edge="#ffffff"
          key={`ice${r}`}
          rect={r}
          scale={scale}
        >
          <Marks
            color="rgba(255,255,255,0.95)"
            points={spread(r, 0.24, 0.16)}
            rotate="-50deg"
            scale={scale}
            size={[0.09, 0.01]}
          />
        </Zone>
      ))}
      {hole.sand?.map((r) => (
        <Zone
          color="#f7dd97"
          edge="#dcb765"
          key={`sand${r}`}
          rect={r}
          scale={scale}
        >
          <Marks
            color="#dcb765"
            points={spread(r, 0.07, 0.05)}
            scale={scale}
            size={[0.009, 0.009]}
          />
        </Zone>
      ))}
      {hole.water?.map((r) => (
        <Zone
          color="#2f8fe8"
          edge="#8fd0ff"
          key={`water${r}`}
          rect={r}
          scale={scale}
        >
          <Marks
            color="rgba(255,255,255,0.55)"
            points={spread(r, 0.14, 0.08)}
            scale={scale}
            size={[0.055, 0.009]}
          />
        </Zone>
      ))}
      {hole.wind?.map((w) => (
        <Wind {...w} key={`wind${w.rect}`} scale={scale} />
      ))}

      {/* the tee */}
      <Disc
        at={[sx, sy]}
        border="rgba(255,255,255,0.55)"
        borderWidth={0.006}
        color="rgba(255,255,255,0.16)"
        r={0.05}
        scale={scale}
      />

      {/* the dip around the hole, darker towards the middle */}
      {[1, 0.82, 0.64].map((share) => (
        <Disc
          at={[hx, hy]}
          color="rgba(0,0,0,0.09)"
          key={`dip${share}`}
          r={SLOPE_R * share}
          scale={scale}
        />
      ))}

      <Disc
        at={[hx, hy]}
        border="rgba(255,255,255,0.45)"
        borderWidth={0.008}
        color="transparent"
        r={HOLE_R + 0.014}
        scale={scale}
      />
      <Disc at={[hx, hy]} color="#0d1f14" r={HOLE_R} scale={scale} />

      {hole.portals?.flatMap(({ a, b }, i) =>
        [a, b].map((at) => (
          <Disc
            at={at}
            border={PORTALS[i % PORTALS.length]}
            borderWidth={0.011}
            color="#ffffff"
            key={`portal${at}`}
            r={PORTAL_R}
            scale={scale}
          >
            <RNView
              style={[
                styles.portal,
                {
                  borderColor: PORTALS[i % PORTALS.length],
                  borderRadius: PORTAL_R * scale,
                  borderWidth: 0.008 * scale,
                  height: 0.05 * scale,
                  width: 0.05 * scale,
                },
              ]}
            />
          </Disc>
        ))
      )}

      {hole.walls?.map((w) => (
        <Bar
          color={SHADOW}
          key={`shadow${w}`}
          scale={scale}
          seg={w}
          shift={0.014}
        />
      ))}
      {hole.walls?.map((w) => (
        <Bar color={world.wall} key={`wall${w}`} scale={scale} seg={w} />
      ))}
      {hole.walls?.map((w) => (
        <Bar
          color={world.wallTop}
          key={`top${w}`}
          r={WALL_R * 0.55}
          scale={scale}
          seg={w}
          shift={-0.003}
        />
      ))}

      {hole.bumpers?.map(([x, y, r]) => (
        <RNView key={`bumper${x}/${y}`} style={StyleSheet.absoluteFill}>
          <Disc at={[x, y + 0.014]} color={SHADOW} r={r} scale={scale} />
          <Disc
            at={[x, y]}
            border="#ffffff"
            borderWidth={r * 0.22}
            color="#ff5fa2"
            r={r}
            scale={scale}
          />
          <Disc at={[x, y]} color="#ffd23f" r={r * 0.36} scale={scale} />
        </RNView>
      ))}
    </>
  );
}

/** Propellers, gates and the flag (it stands above everything flat). */
export function Movers({
  hole,
  scale,
  t,
}: {
  hole: Hole;
  scale: number;
  t: number;
}) {
  const [hx, hy] = hole.hole;
  return (
    <>
      {hole.sliders?.map((s) => (
        <MovingBar
          key={`slider${s.wall}`}
          scale={scale}
          seg={sliderSegment(s, t)}
        />
      ))}
      {hole.spinners?.map((s) => (
        <RNView key={`spinner${s.x}/${s.y}`} style={StyleSheet.absoluteFill}>
          <MovingBar scale={scale} seg={spinnerSegment(s, t)} />
          <Disc
            at={[s.x, s.y]}
            border="#ffffff"
            borderWidth={0.007}
            color="#ffd23f"
            r={0.026}
            scale={scale}
          />
        </RNView>
      ))}
      <Bar
        color={SHADOW}
        r={0.004}
        scale={scale}
        seg={[hx, hy, hx + 0.07, hy + 0.03]}
      />
      <Bar
        color="#ffffff"
        r={0.0055}
        scale={scale}
        seg={[hx, hy, hx, hy - 0.13]}
      />
      <RNView
        style={[
          styles.flag,
          {
            borderBottomWidth: 0.026 * scale,
            borderLeftWidth: 0.08 * scale,
            borderTopWidth: 0.026 * scale,
            left: (hx + 0.004) * scale,
            top: (hy - 0.135) * scale,
          },
        ]}
      />
    </>
  );
}

/** Green, yellow, red: how hard the shot will be. */
export function powerColor(power: number) {
  if (power < 0.4) {
    return "#4ade80";
  }
  return power < 0.75 ? "#ffd23f" : "#ff5a4a";
}

/** The ball with its shadow and, when it rolls, a short trail. */
export function Ball({ golf, scale }: { golf: GolfState; scale: number }) {
  const { vx, vy, x, y } = golf;
  return (
    <>
      {golf.moving
        ? [3, 2, 1].map((i) => (
            <Disc
              at={[x - vx * 0.022 * i, y - vy * 0.022 * i]}
              color={`rgba(255,255,255,${0.42 - i * 0.1})`}
              key={i}
              r={BALL_R * (1 - i * 0.16)}
              scale={scale}
            />
          ))
        : null}
      <Disc
        at={[x + 0.005, y + 0.011]}
        color="rgba(0,0,0,0.3)"
        r={BALL_R}
        scale={scale}
      />
      <Disc
        at={[x, y]}
        border="#c9ced6"
        borderWidth={0.004}
        color="#ffffff"
        r={BALL_R}
        scale={scale}
      />
    </>
  );
}

/** Dots along the way and the putter, drawn back as far as the pull. */
export function AimLine({
  aim,
  golf,
  hole,
  scale,
}: {
  aim: { angle: number; power: number };
  golf: GolfState;
  hole: Hole;
  scale: number;
}) {
  const color = powerColor(aim.power);
  const cos = Math.cos(aim.angle);
  const sin = Math.sin(aim.angle);
  const back = BALL_R + 0.02 + aim.power * 0.1;
  const [px, py] = [golf.x - cos * back, golf.y - sin * back];
  const head = 0.042;
  return (
    <>
      {previewPath(hole, golf, aim.angle, aim.power).map((d, i) => (
        <Disc
          at={[d.x, d.y]}
          border="rgba(0,0,0,0.25)"
          borderWidth={0.002}
          color={color}
          key={`dot-${i + 1}`}
          r={Math.max(0.007, 0.013 - i * 0.0006)}
          scale={scale}
        />
      ))}
      <Bar
        color="#e8edf3"
        r={0.006}
        scale={scale}
        seg={[px, py, px - cos * 0.2, py - sin * 0.2]}
      />
      <Bar
        color="#2b3440"
        r={0.013}
        scale={scale}
        seg={[
          px + sin * head,
          py - cos * head,
          px - sin * head,
          py + cos * head,
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", overflow: "hidden", position: "absolute" },
  disc: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  flag: {
    borderBottomColor: "transparent",
    borderLeftColor: RED,
    borderTopColor: "transparent",
    height: 0,
    position: "absolute",
    width: 0,
  },
  mark: { position: "absolute" },
  portal: { backgroundColor: "#2b2140" },
  windBar: { backgroundColor: "#ffffff", position: "absolute" },
  zone: { overflow: "hidden", position: "absolute" },
});
