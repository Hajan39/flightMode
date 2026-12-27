// Draws the bundled world map of the "map-pin" game: games/map-pin/map/*.png.
// Only needed when the map itself changes. The map data is Natural Earth
// (public domain) from the `world-atlas` package. It is not a dependency of
// the app (a package.json change would start a native build), so install it
// into a scratch folder first:
//   mkdir /tmp/map && cd /tmp/map && npm init -y && npm i world-atlas topojson-client d3-geo
//   NODE_PATH=$(npm root -g) node scripts/build-world-map.mjs /tmp/map
// Needs Playwright (drawing) and Python with Pillow (palette PNGs).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const [, , toolDir] = process.argv;
if (!toolDir) {
  throw new Error("Usage: build-world-map.mjs <folder with world-atlas>");
}
const tools = createRequire(join(resolve(toolDir), "package.json"));
const { feature, mesh } = tools("topojson-client");
const { geoMercator, geoPath } = tools("d3-geo");
const { chromium } = createRequire(import.meta.url)("playwright");

// Keep in sync with games/map-pin/logic.ts (checked by __tests__/mapPin.test.ts).
const LAT_TOP = 78;
const LAT_BOTTOM = -57;
const WIDTH = 4096;
const TILES = 4;
const OUT = "games/map-pin/map";
const LAND = "#f1e8cf";
const COAST = "#b9a67a";
const BORDER = "#b3a070";
const OCEAN = "#4f93bb";

const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const scale = WIDTH / (2 * Math.PI);
const height = Math.round(scale * (merc(LAT_TOP) - merc(LAT_BOTTOM)));

const topo = JSON.parse(
  readFileSync(
    join(toolDir, "node_modules/world-atlas/countries-50m.json"),
    "utf8"
  )
);
const projection = geoMercator()
  .scale(scale)
  .translate([WIDTH / 2, scale * merc(LAT_TOP)])
  .precision(0.3);
const path = geoPath(projection);

// Lines of de facto splits inside one internationally recognised state are not
// drawn (Crimea, Northern Cyprus, Somaliland); the map takes no position.
const DE_FACTO = [
  ["Russia", "Ukraine"],
  ["Cyprus", "N. Cyprus"],
  ["Somalia", "Somaliland"],
];
const { countries } = topo.objects;
const drawn = (a, b) =>
  a !== b &&
  !DE_FACTO.slice(1).some(
    (pair) =>
      pair.includes(a.properties.name) && pair.includes(b.properties.name)
  );
const borders = mesh(topo, countries, drawn);
const inCrimea = (line) =>
  line.every(([lon, lat]) => lon > 32 && lon < 36.8 && lat > 44 && lat < 46.6);
borders.coordinates = borders.coordinates.filter((line) => !inCrimea(line));

const land = path(feature(topo, topo.objects.land));
const lines = path(borders);
const svg = (withBorders) =>
  `<body style="margin:0;background:${OCEAN}"><svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" style="display:block"><path d="${land}" fill="${LAND}" stroke="${COAST}" stroke-width="1.2"/>${
    withBorders
      ? `<path d="${lines}" fill="none" stroke="${BORDER}" stroke-width="1.6"/>`
      : ""
  }</svg></body>`;

const browser = await chromium.launch({
  executablePath: process.env.E2E_CHROMIUM_PATH,
});
async function draw(name, withBorders) {
  const page = await browser.newPage({ viewport: { height, width: WIDTH } });
  await page.setContent(svg(withBorders));
  const files = Array.from({ length: TILES }, (_, i) =>
    join(OUT, `${name}-${i}.png`)
  );
  await Promise.all(
    files.map((file, i) =>
      page.screenshot({
        clip: { height, width: WIDTH / TILES, x: (i * WIDTH) / TILES, y: 0 },
        path: file,
      })
    )
  );
  return files;
}
const files = [
  ...(await draw("borders", true)),
  ...(await draw("plain", false)),
];
await browser.close();
const python = `import sys
from PIL import Image
for f in sys.argv[1:]:
    Image.open(f).convert("RGB").quantize(24, dither=0).save(f, optimize=True)`;
const { status } = spawnSync("python3", ["-c", python, ...files], {
  stdio: "inherit",
});
if (status !== 0) {
  throw new Error("Pillow failed");
}
process.stdout.write(`${WIDTH}×${height}, ${files.length} files\n`);
