import { readFileSync } from "node:fs";
import { join } from "node:path";

import { destinationNames } from "@/data/destinationNames";
import { mapPlaceNames } from "@/data/mapPlaceNames";
import { mapPlaces } from "@/data/mapPlaces";
import {
  distanceKm,
  MAP_ASPECT,
  maxScale,
  minScale,
  pickPlaces,
  pointsFor,
  project,
  ROUNDS,
  revealCamera,
  startCamera,
  TILES,
  toMap,
  toScreen,
  unproject,
  zoomAt,
} from "@/games/map-pin/logic";
import { seededRandom } from "@/utils/daily";

const VIEW = { h: 430, w: 390 };

describe("map places", () => {
  it("have unique ids and a name and country in every language", () => {
    expect(new Set(mapPlaces.map((p) => p.id)).size).toBe(mapPlaces.length);
    const languages = Object.keys(
      mapPlaceNames
    ) as (keyof typeof mapPlaceNames)[];
    expect(languages).toHaveLength(12);
    for (const language of languages) {
      for (const { id } of mapPlaces) {
        const names =
          mapPlaceNames[language][id] ?? destinationNames[language][id];
        expect(names?.[0]).toBeTruthy();
        expect(names?.[1]).toBeTruthy();
      }
    }
  });

  it("lie on the drawn map and enough of them are in Europe", () => {
    for (const place of mapPlaces) {
      const { x, y } = project(place);
      expect(x > 0 && x < 1 && y > 0 && y < MAP_ASPECT).toBe(true);
    }
    expect(mapPlaces.filter((p) => p.europe).length).toBeGreaterThan(30);
  });
});

describe("map projection", () => {
  it("fits the bundled images", () => {
    for (const kind of ["borders", "plain"]) {
      for (let i = 0; i < TILES; i += 1) {
        const png = readFileSync(
          join(process.cwd(), `games/map-pin/map/${kind}-${i}.png`)
        );
        const width = png.readUInt32BE(16) * TILES;
        expect(png.readUInt32BE(20) / width).toBeCloseTo(MAP_ASPECT, 3);
      }
    }
  });

  it("round-trips places through the map and the screen", () => {
    const cam = zoomAt(startCamera("europe", VIEW), VIEW, { x: 90, y: 70 }, 2);
    for (const place of mapPlaces) {
      const p = project(place);
      const back = unproject(toMap(toScreen(p, cam, VIEW), cam, VIEW));
      expect(distanceKm(back, place)).toBeLessThan(0.01);
    }
  });
});

describe("map camera", () => {
  it("keeps the point under the fingers while zooming", () => {
    const cam = startCamera("europe", VIEW);
    const focus = { x: 120, y: 200 };
    const before = toMap(focus, cam, VIEW);
    const after = toMap(focus, zoomAt(cam, VIEW, focus, 1.5), VIEW);
    expect(after.x).toBeCloseTo(before.x, 8);
    expect(after.y).toBeCloseTo(before.y, 8);
  });

  it("never leaves the map or its zoom limits", () => {
    let cam = startCamera("world", VIEW);
    cam = zoomAt(cam, VIEW, { x: 0, y: 0 }, 1000);
    expect(cam.scale).toBe(maxScale(VIEW));
    expect(cam.x - VIEW.w / 2 / cam.scale).toBeGreaterThanOrEqual(-1e-9);
    cam = zoomAt(cam, VIEW, { x: 390, y: 0 }, 0.0001);
    expect(cam).toEqual({ scale: minScale(VIEW), x: 0.5, y: MAP_ASPECT / 2 });
  });

  it("shows the guess and the place together", () => {
    const a = project({ lat: 50, lon: 14 });
    const b = project({ lat: 41, lon: 2 });
    const cam = revealCamera(a, b, VIEW);
    for (const p of [a, b]) {
      const s = toScreen(p, cam, VIEW);
      expect(s.x > 0 && s.x < VIEW.w && s.y > 0 && s.y < VIEW.h).toBe(true);
    }
  });
});

describe("map scoring", () => {
  it("measures real distances", () => {
    const prague = { lat: 50.08, lon: 14.44 };
    expect(distanceKm(prague, { lat: 48.21, lon: 16.37 })).toBeCloseTo(251, -1);
    // The short way across the date line.
    expect(distanceKm({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })).toBeCloseTo(
      222,
      0
    );
  });

  it("gives full points nearby and fewer with distance", () => {
    expect(pointsFor(80, "world")).toBe(1000);
    expect(pointsFor(1500, "world")).toBeGreaterThan(400);
    expect(pointsFor(15_000, "world")).toBeLessThan(5);
    expect(pointsFor(500, "europe")).toBeLessThan(pointsFor(500, "world"));
  });

  it("picks different places of the right region", () => {
    const rng = seededRandom(3);
    for (let i = 0; i < 50; i += 1) {
      const picked = pickPlaces(mapPlaces, "europe", rng);
      expect(new Set(picked.map((p) => p.id)).size).toBe(ROUNDS);
      expect(picked.every((p) => p.europe)).toBe(true);
    }
  });
});
