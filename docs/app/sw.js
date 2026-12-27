// Service worker of the web app (docs/app): stores the whole build on the
// device so every screen, game and sound works offline.
// `build-web-app.mjs` replaces the two placeholders below.
const VERSION = "a8ef3f0c80dc";
const FILES = JSON.parse("[\"+not-found.html\",\"_expo/static/js/web/+not-found-d9379b459505028f76849ec314283991.js\",\"_expo/static/js/web/[id]-11507291e0de2ad52543c43172723762.js\",\"_expo/static/js/web/[id]-6060ddbb076405939e92f8944ecd6a1b.js\",\"_expo/static/js/web/[id]-83eadb3c8f841c0c6f0f606ef18eb406.js\",\"_expo/static/js/web/__common-5d6b46cc6f170dc5a958cb87b50575c8.js\",\"_expo/static/js/web/__expo-metro-runtime-6e3724ee93cf01d4fc4eda69f1d718fc.js\",\"_expo/static/js/web/_layout-518fb5355469f92e7723f1cadd183131.js\",\"_expo/static/js/web/_layout-650ba10711900630fe99ffd6333fa417.js\",\"_expo/static/js/web/_layout-7d232ef59f7750c4d1d88122cfb97917.js\",\"_expo/static/js/web/checklist-afc8cba30d5d7ae3351e55ce699042de.js\",\"_expo/static/js/web/converter-b7576c4ab53c353cb1543e37aabc563c.js\",\"_expo/static/js/web/destinations-afef9eb41c3919042ffe426a0556f431.js\",\"_expo/static/js/web/edit-d3a1585d263200956dd533f51defb708.js\",\"_expo/static/js/web/entry-48759563a452170ed39d984dcc83919b.js\",\"_expo/static/js/web/explore-5a98974de8af453142900d4e90f48846.js\",\"_expo/static/js/web/games-0754297f1b64944af824e9c4edbf06a9.js\",\"_expo/static/js/web/index-1f668ec7edc99694840dc9b4fc510119.js\",\"_expo/static/js/web/index-6e262169d34a9eeec5a640ecfea73959.js\",\"_expo/static/js/web/onboarding-86286a11f17a64153930fe6ff5a1d340.js\",\"_expo/static/js/web/phrasebook-40c8f0589e4de35dd48e996941fac1e5.js\",\"_expo/static/js/web/plus-15546d76b501b6e6462c34e3fb7d978a.js\",\"_expo/static/js/web/preflight-1e854dbcefafb29d7fcf132236b3a7e8.js\",\"_expo/static/js/web/profile-018671002d22486a0f5ce1dbcc4c94f1.js\",\"_expo/static/js/web/relax-237b87b95298d852f3f93df994f405f5.js\",\"_expo/static/js/web/settings-9f2552404b60eda1f6b2c7481f8020f9.js\",\"assets/assets/audio/cabin.8462bbda2646f19cc9c3e58a83464a30.mp3\",\"assets/assets/audio/ocean.3831b0cbd4098b3caa433ab9ab779bd3.mp3\",\"assets/assets/audio/rain.cd0356f72304c7e06d446fcdc8c7462d.mp3\",\"assets/assets/audio/whitenoise.9f6dc67afa2639d59b1c3f725b12ec1f.mp3\",\"assets/assets/fonts/SpaceMono-Regular.49a79d66bdea2debf1832bf4d7aca127.ttf\",\"assets/games/map-pin/map/borders-0.c01f8906dc94e0b2f35f5af30531c757.png\",\"assets/games/map-pin/map/borders-1.c2e76bd6f886da853ee59bf837b4c68b.png\",\"assets/games/map-pin/map/borders-2.c11d3cb87f35ed85fae4c5f18f3ccb99.png\",\"assets/games/map-pin/map/borders-3.c526d00f7980bb58249e1957cd093927.png\",\"assets/games/map-pin/map/plain-0.efa2d12b4da25def16763afe63524f79.png\",\"assets/games/map-pin/map/plain-1.e98baf945b3c72f5edfc7d909a725f7f.png\",\"assets/games/map-pin/map/plain-2.da898511006fbab1731340ced28cf4ba.png\",\"assets/games/map-pin/map/plain-3.c224687bdb070640471f556ae2f9faf1.png\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/AntDesign.3f78af31cca60105799838a1a7a59fbd.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Entypo.31b5ffea3daddc69dd01a1f3d6cf63c5.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/EvilIcons.140c53a7643ea949007aa9a282153849.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Feather.ca4b48e04dc1ce10bfbddb262c8b835f.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome.b06871f281fee6b241d60582ae9369b9.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome5_Brands.3b89dd103490708d19a95adcae52210e.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome5_Regular.1f77739ca9ff2188b539c36f30ffa2be.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome5_Solid.605ed7926cf39a2ad5ec2d1f9d391d3d.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome6_Brands.56c8d80832e37783f12c05db7c8849e2.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome6_Regular.370dd5af19f8364907b6e2c41f45dbbf.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome6_Solid.adec7d6f310bc577f05e8fe06a5daccf.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Fontisto.b49ae8ab2dbccb02c4d11caaacf09eab.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Foundation.e20945d7c929279ef7a6f1db184a4470.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.6e435534bd35da5fef04168860a9b8fa.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialIcons.4e85bc9ebe07e0340c9c4fc2f6c38908.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Octicons.871378c6eab492a3e689a9385dc45a12.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/SimpleLineIcons.d2285965fe34b05465047401b8595dd0.ttf\",\"assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Zocial.1681f34aaca71b8dfb70756bca331eb2.ttf\",\"assets/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png\",\"assets/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png\",\"assets/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png\",\"assets/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png\",\"assets/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png\",\"assets/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png\",\"assets/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png\",\"assets/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png\",\"checklist.html\",\"content/[id].html\",\"converter.html\",\"destinations.html\",\"explore.html\",\"favicon.ico\",\"flight/edit.html\",\"game/[id].html\",\"games.html\",\"icon-180.png\",\"icon-192.png\",\"icon-512.png\",\"index.html\",\"kids/[id].html\",\"kids/index.html\",\"manifest.webmanifest\",\"onboarding.html\",\"phrasebook.html\",\"plus.html\",\"preflight.html\",\"profile.html\",\"pwa.js\",\"relax.html\",\"settings.html\"]");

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
}

async function activate() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name))
  );
  await self.clients.claim();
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
  const cached = await cache.match(urlOf(file));
  if (!cached) {
    return fetch(request);
  }
  const range = request.headers.get("Range");
  return range ? partial(cached, range) : cached;
}

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) => event.waitUntil(activate()));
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
  } else if (known.has(path)) {
    event.respondWith(respond(request, path));
  }
});
