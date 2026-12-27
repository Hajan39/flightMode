// Builds the installable, offline web app into docs/app, which GitHub Pages
// serves at https://hajan39.github.io/flightMode/app/.
//   node scripts/build-web-app.mjs
// Publishing = run this, commit docs/app and merge to main.
//
// The base path must be in app.json for the export, but a committed app.json
// change would start a native Android build — so it is set only during the
// export and the original file is always put back.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, relative, sep } from "node:path";

const BASE = "/flightMode/app";
const OUT = "docs/app";
const SRC = "scripts/web-app";

const HEAD = `<meta name="robots" content="noindex">
<link rel="manifest" href="${BASE}/manifest.webmanifest">
<link rel="apple-touch-icon" href="${BASE}/icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="FlightMode">
<style>html{overscroll-behavior:none;-webkit-text-size-adjust:100%}body{touch-action:pan-x pan-y;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}input,textarea{-webkit-user-select:text;user-select:text}</style>
<script src="${BASE}/pwa.js" defer></script>
</head>`;

function exportWeb() {
  const original = readFileSync("app.json", "utf8");
  const config = JSON.parse(original);
  config.expo.experiments = { ...config.expo.experiments, baseUrl: BASE };
  try {
    writeFileSync("app.json", JSON.stringify(config, null, 2));
    const { status } = spawnSync(
      "npx",
      ["expo", "export", "--platform", "web", "--output-dir", OUT, "--clear"],
      {
        // No analytics and no local .env values in a public build.
        env: {
          ...process.env,
          EXPO_NO_DOTENV: "1",
          EXPO_PUBLIC_ANALYTICS_ENABLED: "false",
          EXPO_PUBLIC_POSTHOG_KEY: "",
        },
        stdio: "inherit",
      }
    );
    if (status !== 0) {
      throw new Error(`expo export failed (${status})`);
    }
  } finally {
    writeFileSync("app.json", original);
  }
}

const listFiles = () =>
  readdirSync(OUT, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(OUT, join(entry.parentPath, entry.name)).split(sep).join("/")
    )
    .sort();

rmSync(OUT, { force: true, recursive: true });
exportWeb();

// Duplicates and development files nobody opens.
for (const extra of ["(tabs)", "_sitemap.html", "_expo/.routes.json"]) {
  rmSync(join(OUT, extra), { force: true, recursive: true });
}

for (const file of listFiles().filter((name) => name.endsWith(".html"))) {
  const path = join(OUT, file);
  const html = readFileSync(path, "utf8");
  const next = html
    .replace("</head>", () => HEAD)
    .replace("shrink-to-fit=no", "maximum-scale=1, viewport-fit=cover");
  if (!(next.includes("pwa.js") && next.includes("viewport-fit=cover"))) {
    throw new Error(`Unexpected page markup in ${file}`);
  }
  writeFileSync(path, next);
}

for (const file of [
  "icon-180.png",
  "icon-192.png",
  "icon-512.png",
  "manifest.webmanifest",
]) {
  copyFileSync(join(SRC, file), join(OUT, file));
}
writeFileSync(
  join(OUT, "pwa.js"),
  readFileSync(join(SRC, "pwa.js"), "utf8")
    .replace("__BASE__", BASE)
    .replace("__BUILD__", new Date().toISOString().slice(0, 16))
);

const files = listFiles();
const sw = readFileSync(join(SRC, "sw.js"), "utf8");
const hash = createHash("sha256").update(sw);
for (const file of files) {
  hash.update(file).update(readFileSync(join(OUT, file)));
}
writeFileSync(
  join(OUT, "sw.js"),
  sw
    .replace("__VERSION__", hash.digest("hex").slice(0, 12))
    .replace('"__FILES__"', () => JSON.stringify(JSON.stringify(files)))
);
const check = spawnSync("node", ["--check", join(OUT, "sw.js")], {
  stdio: "inherit",
});
if (check.status !== 0) {
  throw new Error("The generated service worker is not valid JavaScript");
}
console.log(`${files.length} files for offline use in ${OUT}`);
