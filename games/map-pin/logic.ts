// Pure logic of the map game: projection, camera, distances, scoring, rounds.
import type { MapPlace } from "@/data/mapPlaces";

/** Must match scripts/build-world-map.mjs, which draws the bundled images. */
const LAT_TOP = 78;
const LAT_BOTTOM = -57;
export const TILES = 4;
export const ROUNDS = 8;
export const MAX_SCORE = 1000;
const EARTH_KM = 6371;
const RAD = Math.PI / 180;

const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
/** Map height when its width is 1. */
export const MAP_ASPECT = (merc(LAT_TOP) - merc(LAT_BOTTOM)) / (2 * Math.PI);

export interface Point {
  x: number;
  y: number;
}
export interface LonLat {
  lat: number;
  lon: number;
}
export type Region = "world" | "europe";

/** Map units: x 0–1 across, y 0–MAP_ASPECT down. */
export function project({ lat, lon }: LonLat): Point {
  return {
    x: (lon + 180) / 360,
    y: (merc(LAT_TOP) - merc(lat)) / (2 * Math.PI),
  };
}

export function unproject({ x, y }: Point): LonLat {
  const m = merc(LAT_TOP) - y * 2 * Math.PI;
  return {
    lat: (2 * Math.atan(Math.exp(m)) - Math.PI / 2) / RAD,
    lon: x * 360 - 180,
  };
}

/* ----------------------------------------------------------------- camera */

/** `scale` = map width in dp; `x`/`y` = map unit in the middle of the view. */
export interface Camera extends Point {
  scale: number;
}
export interface ViewSize {
  h: number;
  w: number;
}

/** Whole map width visible … 16× closer. */
export const minScale = (view: ViewSize) => view.w;
export const maxScale = (view: ViewSize) => view.w * 16;

const clampAxis = (center: number, visible: number, size: number) =>
  visible >= size
    ? size / 2
    : Math.max(visible / 2, Math.min(size - visible / 2, center));

export function clampCamera(cam: Camera, view: ViewSize): Camera {
  const scale = Math.max(minScale(view), Math.min(maxScale(view), cam.scale));
  return {
    scale,
    x: clampAxis(cam.x, view.w / scale, 1),
    y: clampAxis(cam.y, view.h / scale, MAP_ASPECT),
  };
}

export const toScreen = (p: Point, cam: Camera, view: ViewSize): Point => ({
  x: (p.x - cam.x) * cam.scale + view.w / 2,
  y: (p.y - cam.y) * cam.scale + view.h / 2,
});

export const toMap = (p: Point, cam: Camera, view: ViewSize): Point => ({
  x: (p.x - view.w / 2) / cam.scale + cam.x,
  y: (p.y - view.h / 2) / cam.scale + cam.y,
});

/** Zooms by `factor`, keeping the map point under `focus` in place. */
export function zoomAt(
  cam: Camera,
  view: ViewSize,
  focus: Point,
  factor: number
): Camera {
  const fixed = toMap(focus, cam, view);
  const scale = Math.max(
    minScale(view),
    Math.min(maxScale(view), cam.scale * factor)
  );
  return clampCamera(
    {
      scale,
      x: fixed.x - (focus.x - view.w / 2) / scale,
      y: fixed.y - (focus.y - view.h / 2) / scale,
    },
    view
  );
}

export function startCamera(region: Region, view: ViewSize): Camera {
  if (region === "world") {
    return clampCamera({ scale: view.w, x: 0.5, y: MAP_ASPECT / 2 }, view);
  }
  const a = project({ lat: 71, lon: -25 });
  const b = project({ lat: 34, lon: 45 });
  return clampCamera(
    {
      scale: Math.min(view.w / (b.x - a.x), view.h / (b.y - a.y)),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    },
    view
  );
}

/** Camera that shows both the guess and the right place after an answer. */
export function revealCamera(a: Point, b: Point, view: ViewSize): Camera {
  const pad = 1.7;
  return clampCamera(
    {
      scale: Math.min(
        view.w * 7,
        view.w / Math.max(1e-6, Math.abs(a.x - b.x) * pad),
        view.h / Math.max(1e-6, Math.abs(a.y - b.y) * pad)
      ),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    },
    view
  );
}

/* ---------------------------------------------------------------- scoring */

/** Great-circle distance in km. */
export function distanceKm(a: LonLat, b: LonLat): number {
  const s =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) *
      Math.cos(b.lat * RAD) *
      Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Full points up to `free` km (a fingertip on the map), then fading out;
 * Europe is judged more strictly than the whole world.
 */
export function pointsFor(km: number, region: Region): number {
  const [free, fade] = region === "world" ? [100, 1800] : [40, 500];
  return Math.round(MAX_SCORE * Math.exp(-Math.max(0, km - free) / fade));
}

/** `ROUNDS` different places of the region, in random order. */
export function pickPlaces(
  places: readonly MapPlace[],
  region: Region,
  rng: () => number
): MapPlace[] {
  const pool = places.filter((p) => region === "world" || p.europe);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, ROUNDS);
}
