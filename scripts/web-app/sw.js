// Service worker of the web app (docs/app): stores the whole build on the
// device so every screen, game and sound works offline.
// `build-web-app.mjs` replaces the two placeholders below.
const VERSION = "__VERSION__";
const FILES = JSON.parse("__FILES__");

const PREFIX = "flightmode-app-";
const CACHE = PREFIX + VERSION;
const HASHED = /[.-][0-9a-f]{32}\.\w+$/;
const RANGE = /^bytes=(\d*)-(\d*)$/;
const TRAILING_SLASHES = /\/+$/;
const known = new Set(FILES);

/** Exported file for an app path — same order as e2e/serve.mjs. */
function resolvePage(path) {
  const clean = path.replace(TRAILING_SLASHES, "");
  const parent = clean.slice(0, clean.lastIndexOf("/") + 1);
  const candidates = [
    clean,
    `${clean}.html`,
    clean ? `${clean}/index.html` : "index.html",
    parent ? `${parent}[id].html` : "",
  ];
  return candidates.find((file) => known.has(file)) ?? "index.html";
}

/** [start, end] (inclusive) of a Range header, or null when not satisfiable. */
function parseRange(header, size) {
  const match = RANGE.exec(header);
  if (!match || (match[1] === "" && match[2] === "")) {
    return null;
  }
  const suffix = match[1] === "";
  const start = suffix
    ? Math.max(0, size - Number(match[2]))
    : Number(match[1]);
  const end =
    suffix || match[2] === "" ? size - 1 : Math.min(size - 1, Number(match[2]));
  return start <= end ? [start, end] : null;
}

const urlOf = (file) =>
  new URL(
    file.split("/").map(encodeURIComponent).join("/"),
    self.registration.scope
  ).href;

async function store(cache, file) {
  const url = urlOf(file);
  // Hashed files never change, so an update reuses what is already stored.
  const old = HASHED.test(file) ? await caches.match(url) : undefined;
  const response = old ?? (await fetch(url, { cache: "no-cache" }));
  if (!response.ok) {
    throw new Error(`${response.status} ${file}`);
  }
  await cache.put(url, response);
}

async function install() {
  const cache = await caches.open(CACHE);
  const queue = [...FILES];
  const worker = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      // biome-ignore lint/performance/noAwaitInLoops: four parallel workers, each one file at a time
      await store(cache, file);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  // iOS rarely really closes a Home Screen app, so an update must not wait for
  // that: from now on every page load gets the new version. A page that is
  // still open keeps its old files (see `respond` and `dropOlder`).
  await self.skipWaiting();
}

/**
 * Deletes versions older than this one (caches are listed oldest first; a
 * newer one may be downloading). Called when a page of this version loads,
 * so the page that was open during the update could still use its old files.
 */
async function dropOlder() {
  const names = (await caches.keys()).filter((n) => n.startsWith(PREFIX));
  const older = names.slice(0, Math.max(0, names.indexOf(CACHE)));
  await Promise.all(older.map((name) => caches.delete(name)));
}

/** Safari plays audio only from a server that answers Range requests. */
async function partial(response, header) {
  const blob = await response.blob();
  const range = parseRange(header, blob.size);
  if (!range) {
    return new Response(null, {
      headers: { "Content-Range": `bytes */${blob.size}` },
      status: 416,
    });
  }
  const [start, end] = range;
  const type = response.headers.get("Content-Type") ?? "";
  return new Response(blob.slice(start, end + 1, type), {
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${blob.size}`,
      "Content-Type": type,
    },
    status: 206,
  });
}

async function respond(request, file) {
  const cache = await caches.open(CACHE);
  // A page of the previous version asks for its own hashed files.
  const cached =
    (await cache.match(urlOf(file))) ?? (await caches.match(urlOf(file)));
  if (!cached) {
    return fetch(request);
  }
  const range = request.headers.get("Range");
  return range ? partial(cached, range) : cached;
}

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim())
);
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { scope } = self.registration;
  const url = new URL(request.url);
  // Live rates, articles and other hosts go straight to the network.
  if (request.method !== "GET" || !url.href.startsWith(scope)) {
    return;
  }
  const path = decodeURIComponent(
    url.pathname.slice(new URL(scope).pathname.length)
  );
  if (request.mode === "navigate") {
    event.respondWith(respond(request, resolvePage(path)));
    event.waitUntil(dropOlder());
  } else if (known.has(path) || HASHED.test(path)) {
    event.respondWith(respond(request, path));
  }
});
