# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run start            # dev server (Expo Go / simulator)
npm run android          # open on Android
npm run ios              # open on iOS
npm run web              # open in browser

npm run ota:preview -- "message"    # OTA update to preview channel
npm run ota:production -- "message" # OTA update to production channel
npm run eas:build:android           # EAS native build
npm run deploy:android              # EAS build + auto-submit
npm run deploy:internal             # EAS build + submit to Internal testing (generates pre-launch report)

npm test                            # Jest (jest-expo) — pure logic/data tests in __tests__/
npm run check / npm run lint        # Ultracite/Biome lint (strict preset; CI fails on errors)
npm run typecheck                   # tsc --noEmit
npm run fix                         # Ultracite/Biome lint with auto-fix
npm run e2e                         # Playwright E2E on a fresh web export (E2E_SKIP_BUILD=1 reuses dist-e2e/)
npm run e2e:build                   # just the web export into dist-e2e/
```

**Git hooks** (`.githooks/`, no extra dependency): enable once per clone with `git config core.hooksPath .githooks`.
- `pre-commit` — Ultracite on the staged files: auto-fixes formatting/safe fixes and re-stages them (files with unstaged edits are checked but not auto-fixed), then blocks the commit on remaining Biome errors.
- `pre-push` — `tsc --noEmit` + Jest (≈1.5 min). E2E stays in CI.
- Emergency bypass: `--no-verify` (CI still enforces the same gate).

Jest (`jest-expo`) is configured for fast, pure-logic/data tests in `__tests__/` (locale parity, game-registry & achievement integrity, destinations, Sudoku puzzle validity) — run `npm test`. These do NOT render RN components. Linting is **Ultracite** (strict Biome preset, `biome.jsonc`) — run `npm run check`; also validate with `npx tsc --noEmit`. The biome.jsonc documents every deliberate deviation (React Compiler makes noJsxPropsBind moot, Expo Router filenames, bitwise math in game solvers, feature-grouped locale files); don't add new rule exceptions without a stated reason.

## Architecture

**Stack:** Expo 58 · React Native 0.88 · React 19 · Expo Router · Zustand 5 · AsyncStorage · expo-audio · expo-sensors · PostHog

**App version:** 1.9.0 (in `app.json`). Bundle IDs: `com.hajan39.flightmode` (iOS + Android).

**Navigation:** Expo Router. Root stack in `app/_layout.tsx`. Main tabs in `app/(tabs)/`. Detail routes: `app/game/[id].tsx`, `app/content/[id].tsx`, `app/flight/edit.tsx`. Profile, settings, `app/preflight.tsx` (offline-readiness), `app/checklist.tsx` (travel checklist) and `app/converter.tsx` (currency/units) are modal stack screens; `app/destinations.tsx` (destination tips) and `app/phrasebook.tsx` are pushed card screens. Onboarding flow at `app/onboarding.tsx` (4 steps: welcome + language, offline, preferences, currency).

**Home:** `app/(tabs)/index.tsx` is an orchestrator; every section lives in `components/home/*` (`HomeSection` wrapper + shared `homeStyles`, `FlightCard`, `LandedCard`, `GameCardRow`, `HomeCtaRow`, `DailyChallengeCard`, `WelcomeCard`, `StatsSnapshot`, `DestinationCard`, `TravelToolsRow`, `FeaturedArticles`). Section order depends on `useFlightPhase()` (`utils/flightPhase.ts`): `none | preflight | inflight | landed` — for 48 h after arrival Home leads with the destination, not the flight.

**Travel tools (all offline):** `data/destinations.ts` carries `timezone`, `utcOffsetMinutes`, `phraseLanguage`, `currencyCode` per city; `utils/timezone.ts` (destination local time + jet-lag plan, Intl with offset fallback), `data/checklist.ts` + `store/useChecklistStore.ts` (destinations can add a "For {city}" block via `checklistExtras`), `data/phrases.ts` (24 languages × 12 phrases), `data/currencies.ts` + `utils/convert.ts` (bundled approximate rates = offline baseline), `store/useRatesStore.ts` + `utils/ratesSync.ts` + `components/RatesSyncBootstrap.tsx` (live rates from open.er-api.com when online, 12 h cooldown, sync-policy gated; `getEffectiveCurrencies()` overlays them on the bundle and appends provider-only codes named via `data/currencyNames.ts`).

**Optional flight lookup (online, off in production):** `services/flight-lookup/` is a Cloudflare Worker (own package.json/lockfile/tsconfig; pure logic in `src/core.ts`, tested from root Jest; deployed by `.github/workflows/deploy-flight-lookup.yml`; `release-main` ignores `services/**`) proxying AeroDataBox with a KV cache. App side: `utils/flightLookup.ts` (enabled only when `EXPO_PUBLIC_FLIGHT_LOOKUP_URL` is set; honours Online Sync), `hooks/useFlightLookup.ts`, `components/FlightLookupControls.tsx`, `utils/flightLookupFill.ts`, `data/destinationAirports.ts` (IATA → destination). Analytics: `flight_lookup_result` only — never number/date.

**Tab screens:**
- `(tabs)/index.tsx` — Home (daily challenge, quick actions, flight utility, recommendations)
- `(tabs)/games.tsx` — Game discovery with search + category/intent filters
- `(tabs)/explore.tsx` — Article/content browsing
- `(tabs)/relax.tsx` — Breathing exercise + ambient audio + sleep timer

**State:** Zustand stores with AsyncStorage persist. Never introduce a new global state layer.
- `store/useGameStore.ts` — game progress (`lastScore`, `currentStreak`, `bestStreak`, `levelStars?`), migration version **4** (v4 resets duel-dice scores after its score-scale change)
- `store/useSettingsStore.ts` — theme, language, sync policy
- `store/useFlightStore.ts` — manual flight duration + `log` (Flight Passport: every saved flight, upserted by id, no flight number; persist version **1**); passport totals/stamps via `utils/passport.ts`, shown by `components/PassportSection.tsx` in Profile; exports `getElapsedMinutes()`, `getRemainingMinutes()`, `getFlightProgress()`
- `store/useAchievementStore.ts` — unlock history, session counters (flights, relax, articles, sounds, streak)
- `store/useAudioStore.ts` — ambient audio player, sleep timer; **not persisted** (has `any` typing debt)
- `store/useNetworkStore.ts` — online/offline + network type; **not persisted**
- `store/useContentStore.ts` — optional remote article sync; persists items/version/lastSyncAt only
- `store/useDailyStore.ts` — result of each daily game (first finished attempt, persisted)
- `store/useSavedMatchStore.ts` — one unfinished game of chess and draughts each, as moves (persisted)
- `store/useDiscoveryStore.ts` — `seenGameIds` for the Home "New to try" row (persisted)
- `store/useImageCacheStore.ts` — remote article image cache (url → local uri)
- `store/useChecklistStore.ts` — travel checklist ticks per flight + custom items (persisted)
- `store/usePlayersStore.ts` — multiplayer seat names + last player count (persisted)
- `store/useRatesStore.ts` — live exchange rates + `ratesAsOf`/`lastSyncAt` (persisted; status not persisted)
- `store/useSupporterStore.ts` — FlightMode Plus entitlement (`plus`) + tip count (persisted, cached offline)
- `store/useSettingsStore.ts` also holds `lastReviewPromptAt` + `reviewDone` (rating-dialog gate) and `homeCurrency` (converter default, set in onboarding/settings)

**Styling:** React Native `StyleSheet` + inline styles. Design tokens:
- `constants/Colors.ts` — theme palettes: `light`, `dark`, `crazy` (text, background, tint, card, surface, elevated, border, mutedText, etc.)
- `constants/Spacing.ts` — `Spacing` (xs–4xl) and `Radius` and `Shadow` presets
- `tint` is used both as fill and as text, so every palette keeps it AA on all surfaces; text on it is always `onTint` (tested). Stacked screens spread `useTabletLayout().capStyle` on the scroll content (640 dp column on tablets).
- `components/SelectField.tsx` — the picker for any list longer than a few options (field with the current choice + full-screen list, optional search). Do not add sideways-scrolling chip rows for choosing a value.
- `constants/Typography.ts` — `FontSize`, `FontWeight`, `TextStyle` presets (statLabel, cardTitle, buttonPrimary, etc.)

Theme modes: `system / light / dark / crazy` (free) + `midnight / sunset` (Plus). No NativeWind.

**Localization:** `hooks/useTranslation.ts` → `i18n/locales/*.ts`. 12 languages (`en/cs/de/es/fr/hi/it/ja/ko/pl/pt/zh`). Language preference order: stored > system > en. Content (`data/content.json`): all 44 free articles + 6 Plus guides in `en/cs/de`, the 14 Travel Tips + Health ones also in `es/fr/it/pl/pt`; other languages render articles in English with an `EN` badge (`hasLanguage()` in `hooks/useContentItems.ts`). Destination tip labels are localized via `labelKey`; tip text stays English.

**Types:** `types/game.ts` (GameProgress, GameConfig, GameCategory, GameDifficulty, GamePlayMode), `types/flight.ts` (Flight), `types/content.ts` (ContentItem).

## Games

54 games. Single source of truth: **`data/games.ts`** exports `gameRegistry`, `gamesById`, `dailyChallengeGames`, `playTogetherGames`, `getGameById()`.

Each game is a self-contained module at `games/<id>/index.tsx`. All games must call `useGameStore().updateProgress()` to record results.

**Complete game list:**

| ID | Category | Difficulty | Notes |
|---|---|---|---|
| `memory` | brain | easy | Card matching |
| `reaction` | reflex | easy | Reaction timer |
| `sky-math` | brain | medium | Math quiz |
| `quiz` | brain | medium | Trivia: Mix / World / Aviation modes (see Quiz pool) |
| `runway-landing` | reflex | medium | Landing minigame |
| `cabin-call` | reflex | medium | Crew-command icon matching (visual, not audio) |
| `air-traffic-control` | strategy | hard | Flight routing |
| `flight-path` | strategy | hard | Plane-type runway matching |
| `sky-defense` | strategy | hard | Tower defense |
| `stack-sort` | brain | hard | Sorting puzzle; tracks `levelStars` |
| `duel-tictactoe` | multiplayer | medium | Shared-screen; 3×3 + 5×5 |
| `duel-dice` | multiplayer | easy | Pass-and-play |
| `duel-connect4` | multiplayer | medium | Shared-screen |
| `duel-emoji-find` | multiplayer | easy | Pass-and-play |
| `duel-hangman` | multiplayer | medium | Pass-and-play; supports 1-player |
| `cross-air-radar` | multiplayer | medium | Pass-and-play; Battleship-style |
| `cross-code-breaker` | multiplayer | hard | Pass-and-play; Mastermind |
| `cross-liars-dice` | multiplayer | hard | Pass-and-play |
| `split-duel` | multiplayer | easy | Shared-screen, simultaneous: phone flat between players, top pane rotated 180°; 5 reflex mini-rounds, first to 3 |
| `seat-neighbor` | multiplayer | easy | Pass-and-play icebreaker for 2: mind-meld + would-you-rather, shared Sync score (cooperative, `updateProgress` directly) |
| `emoji-story` | multiplayer | easy | Pass-and-play 2–6: emoji story chain in 3 acts, connector words, secret voting; story-only mode |
| `category-blitz` | multiplayer | easy | Pass-and-play 2–6: name as many things in a category as you can in 20 s, the others judge; 3 rounds each |
| `tilt-balance` | reflex | medium | Accelerometer (`expo-sensors`): hold the phone flat, keep the ball in a shrinking ring against turbulence gusts; solo or pass-and-play 1–6. Falls back to an explanatory screen when no motion sensor is available |
| `twenty-forty-eight` | brain | hard | 2048 sliding-tile puzzle; 15 min |
| `minesweeper` | strategy | medium | Classic mine-sweeping; 10 min |
| `word-scramble` | brain | medium | Unscramble aviation words |
| `color-clash` | brain | medium | Stroop test |
| `simon-says` | brain | medium | Memory sequence |
| `whack-mole` | reflex | easy | Tap moles |
| `higher-lower` | reflex | easy | Predict numbers |
| `odd-one-out` | brain | easy | Find the odd emoji |
| `word-guess` | brain | medium | Wordle-style; Czech/German/English pools with native keyboards (cs/de QWERTZ + accent rows) |
| `sudoku` | brain | hard | 9×9 logic puzzle; 15 verified bank puzzles, each served as a random symmetry variant (`transformPuzzle`) |
| `snake` | reflex | medium | Classic snake; D-pad controls |
| `cabin-lights` | brain | medium | Lights Out puzzle; 5 rounds 3×3→5×5 |
| `sliding-puzzle` | brain | medium | Classic 15-puzzle (4×4 sliding tiles) |
| `cargo-catch` | reflex | medium | Catch falling cargo, dodge bombs; 60s |
| `word-search` | brain | medium | Classic 8×8 (6 words) or big 10×10 osmisměrka whose leftover letters spell a hidden message (cs/de/en lists in `words.ts`); tap-tap or drag to select |
| `runway-jam` | strategy | medium | Rush Hour-style sliding logic; 18 free BFS-verified levels (expert tier 16–27 opt. moves) + 12 Plus expert levels (19–30, 28–46 opt. moves), solver-powered hints, per-level stars |
| `nonogram` | brain | hard | Picross "Sky Pixels"; 15 free line-logic-solvable puzzles (5×5→10×10) + 10 Plus travel pictures (16–25, 10×10→12×12; 12×12 is the phone-width cap), forced-cell hints |
| `sun-moon` | brain | medium | Takuzu/Binairo balance puzzle; 16 free unique-solution levels (4×4→8×8) + 10 Plus 10×10 levels (17–26), solution hints |
| `sky-match` | brain | easy | Match-3 (8×8, 6 travel icons); line/bomb/star specials, cascades; 30 move-limited levels with score targets + `levelStars`; greedy-bot test calibrates targets |
| `cargo-blocks` | brain | medium | 1010!-style block puzzle: drag 3 pieces into an 8×8 hold, full rows/columns clear, combos + streaks |
| `solitaire` | strategy | medium | Klondike, draw 1 / draw 3; tap-to-move + drag, unlimited undo, auto-complete |
| `mahjong` | brain | medium | Mahjong solitaire with travel emoji tiles; 3 layouts (48/84/78 tiles), deals generated solvable (reverse pair placement), hint / shuffle / undo |
| `box-breaker` | reflex | medium | Breakout: 12 layouts with 1–3-hit boxes, bombs (chain blasts), mystery boxes, steel corridors; paddle english + speed-up; wide / multi / fire / life power-ups; finger or tilt (`expo-sensors`); bot test proves every layout clearable without tunnelling |
| `maze-muncher` | reflex | medium | Pac-Man-style maze (19×21, mirrored): 4 ghosts with scatter/chase targeting, power dots, tunnel; swipe or tilt |
| `mini-golf` | reflex | medium | 90 free holes (18 hand-made in `holes.ts`, 72 generated and solved by `scripts/build-golf-holes.mjs` into `moreHoles.ts` — re-run it after a physics change, never hand-edit), slingshot aiming, fixed-step physics in `logic.ts` (walls, sand, ice, water, wind, tunnels, propellers, sliding gates, a dip around the hole that pulls slow balls in); `levelStars`; the test replays a within-par solution of every hole; `generateHole` makes the daily hole |
| `number-guess` | brain | medium | Wordle-style with 4/5/6 digits, 6 tries, plus a higher/lower arrow per guess |
| `map-pin` | brain | medium | Pin 8 places on a bundled world map (World / Europe; borders + countries can be hidden); 96 places in `data/mapPlaces.ts`, names in `data/mapPlaceNames.ts` + `destinationNames`; images drawn by `scripts/build-world-map.mjs` from Natural Earth (public domain) |
| `chess` | strategy | hard | Full rules (castling, en passant, promotion, all draws; move counts tested against published perft values); computer (3 levels) or two people; undo |
| `checkers` | strategy | medium | Draughts with Czech rules (men capture forwards only, flying queens, compulsory capture, queen first); same screen as chess |
| `darts` | reflex | medium | 301; hold – aim (above the finger, hand shakes) – let go; board picture from `scripts/build-dartboard.py` |
| `pool` | reflex | medium | 9 balls, drag-back shot with preview line; solo (fewest shots), computer, or two people (first to 5) |

**Games against the computer or a friend** (`chess`, `checkers`, `darts`, `pool`) share `components/versus/`: `VersusMenu`, `useVersus` (seats, recording: computer 100/200/300 by level, draw 50; two people → `recordMatch`), `VersusResult`, and `BoardMatch` (a complete 8×8 board screen driven by a `BoardRules` object; the unfinished game is kept as a list of moves in `store/useSavedMatchStore.ts` and replayed by `utils/savedMatch.ts`). Board opponents use `utils/boardSearch.ts` (alpha-beta with a **node** budget, so it is deterministic and never depends on the clock).

**Colours of games and sections:** `constants/GameLooks.ts` is the one place: `GAME_LOOKS` (colour + three icons for every registry game, tested), `CATEGORY_LOOKS`, `articleLook()`, `LOOKS` (palette for tools and icons), fixed in every theme; text on `color` is `ON_LOOK` (AA, tested). The host provides the game id, so shared components read `useGameLook()` — `GameHero` (start card; icon tiles unless `art` is given), `LookButton` (start button), `PlayerSetup`, `GamePauseOverlay`, `GameResult`, `DailyDone`. Icons elsewhere use `IconBadge`. **No emoji on the screen** (they differ on every phone): render any text or data that may hold one with `components/PictureText.tsx`, which draws the MaterialCommunityIcons icon from `constants/Pictures.ts`; emoji stay in data, saves and translations only as a key (`__tests__/pictures.test.ts` checks that each has an icon). Exceptions: `duel-emoji-find`, `emoji-story`, kids mode. A new game needs an entry in `GAME_LOOKS` and a `GameHero` + `LookButton` start screen. `app/_layout.tsx` sets the base status-bar style per theme, the game host overrides it with light icons. Mini-golf draws the hole in `games/mini-golf/Course.tsx` (`Ground` = static, `Movers`, `Ball`, `AimLine`; `WORLDS` = one palette per six holes) — shapes must sit exactly where `logic.ts` has them.

**Drag surfaces:** every view a game drags or swipes on needs `dragSurface` (`constants/dragSurface.ts`) in its style — without it Safari may take over the gesture on the web.

**Daily game:** one game with one level a day, the same for everybody, computed offline from the calendar date (`utils/daily.ts`: `dailyNumber`, `dailyGameId`, seeded `dailyRandom`). Rotation = `DAILY_GAMES` (`mini-golf`, `number-guess`, `sudoku`, `map-pin`, `cabin-lights`, `mahjong`, `sliding-puzzle`), which must equal the games with `isDailyChallenge` in `data/games.ts`. Home opens `/game/<id>?daily=1`; the host provides the day through `DailyProvider`, and the game takes its randomness from `useDailyRandom(id)` (`hooks/useDaily.ts`) — `Math.random` in normal play. One try a day: the first finished game is stored in `store/useDailyStore.ts`, afterwards the host shows `components/DailyDone.tsx` instead of the game; `GameControls`, `GamePauseOverlay` and `GameResult` hide restart / play again in the daily game (a game with its own buttons must do the same), and quitting must not call `updateProgress`. An unfinished game goes on after leaving: every daily game keeps its state with `useDailySave(state, restore)` (`attempt` in the store; no ticking values, clocks through `savedSeconds`). To add a game: its level must come only from that generator (no locale-dependent data), then add it to `DAILY_GAMES` + the flag and save it with `useDailySave` (`__tests__/dailySave.test.ts`). **Changing the rotation or anything a daily level is made from (order of `mapPlaces`, Sudoku bank, `generateHole` …) gives different app versions different levels on the same day** — `__tests__/daily.test.ts` pins them.

**Play modes:** `bestOf` · `passAndPlay` · `sharedScreen` · `crossDevice`

Shared game UX components (use these, don't reinvent):
- `components/GameResult.tsx` — result overlay with Best/Last/Streak + "New Best!" badge (`last` = the previous game: pass `previousLast` from the `updateProgress` result)
- `components/GameControls.tsx` — floating pause + reset button row
- `components/GamePauseOverlay.tsx` — Resume / Restart / Quit modal
- `components/GameCountdown.tsx` — 3-2-1-GO overlay with haptic ticks
- `components/GameRules.tsx` — rules display (has a regex that triggers a lint warning — known debt)

Multiplayer (pass-and-play / shared-screen) components in `components/multiplayer/` — every multiplayer game uses them:
- `PlayerSetup` — player count (2–6 or `fixedCount`), optional per-seat names (persisted in `store/usePlayersStore.ts`), game options via `children` (`OptionChips`)
- `TurnBanner`, `PlayerScoreStrip`, `PassDeviceOverlay` (opaque hand-off; `secret` adds "Don't peek"), `MatchResult` (leaderboard: Rematch / Change players / Quit)
- `hooks/useMatchPlayers.ts` → `MatchPlayer { index, name, color, isHost }`; seat colors are `PlayerColors` in `constants/Colors.ts`

**Simultaneous touches:** React Native has one touch responder, so two `Pressable`s cannot be pressed at once. `split-duel` therefore handles raw `onTouch*` events on one root view (`games/split-duel/DuelTouchArea.tsx`, hit-testing in `logic.ts`); reuse that for any game where two people touch the screen at the same time.

**Multiplayer scoring convention:** call `recordMatch(gameId, standings)` from `utils/multiplayerScoring.ts` **once per match**. It records the host's (seat 0 = device owner) score and `won = host is the sole winner` (draw = not won), so `highScore`/streaks stay meaningful. Cooperative games (`seat-neighbor`) call `updateProgress` directly with the shared score.

**To add a game:**
1. Create `games/<id>/index.tsx`
2. Register in `data/games.ts`
3. Add translation keys (`titleKey`, `descriptionKey`, `rulesKey`) to all 12 locale files
4. Wire `loadComponent` via `require("@/games/<id>").default`
5. Add its colour and picture to `GAME_LOOKS` (`constants/GameLooks.ts`)
6. Ensure `updateProgress()` is called on game end

**Screen size rule:** games must read size from `useGameDimensions()` (`hooks/useGameDimensions.ts`), never `useWindowDimensions` / `Dimensions`. The game host (`app/game/[id].tsx`) renders every game in a centred portrait column (width ≤ 0.75 × window height), so boards sized from the width fit on landscape tablets; fit tall grids to `height` too (see `games/memory`). Orientation: the manifest is not locked (Play flags locks on large screens); `components/OrientationPolicy.tsx` locks portrait at runtime only on phones (smallest side < 600 dp) and unlocks rotation on tablets/foldables. `tilt-balance` maps accelerometer axes to screen axes via `gravityTilt` (Android sign flip + `deviceToScreenTilt` for DeviceMotion's display rotation); `box-breaker` and `maze-muncher` reuse it.

**Timer rule:** timed games must derive elapsed time from `Date.now()` wall-clock deadlines, not chained JS `setTimeout` ticks — fast taps can inflate tick-based timers.

## Web app (iPhone without the App Store)

`docs/app/` is an installable, fully offline web build served by GitHub Pages at `https://hajan39.github.io/flightMode/app/` (Safari → Share → Add to Home Screen; `noindex`, no analytics). **Generated — never hand-edit:** run `node scripts/build-web-app.mjs`, commit, merge to `main`. It is not rebuilt automatically, so re-run it when web users should get the newest version. The script sets `experiments.baseUrl` in `app.json` only during the export (a committed `app.json` change would start a native build) and adds `scripts/web-app/` files: `sw.js` (precaches everything, resolves routes, answers Range requests — Safari audio needs them), `pwa.js` (install hint / offline-ready message), manifest and icons. Updates install in the background: the new service worker takes over at once (`skipWaiting`), a tappable message offers a reload, and any later start shows the new version; the page still open keeps its old files because older caches are deleted only when a page of the new version loads. The app also looks for updates when it returns to the foreground. Settings shows the web build time. `e2e/web-app/` tests the committed `docs/app` (offline, update, touch games) in Chromium and WebKit: `npx playwright test --config e2e/web-app.config.ts --project chromium` (WebKit only in CI). No haptics or purchases; `tilt-balance` needs an iOS motion permission the app does not request on web.

## E2E (Playwright, web export)

`e2e/` drives the Expo **web** build in Chromium (`@playwright/test`, pinned to match the CI/sandbox browsers). `e2e/playwright.config.ts` webServer runs `expo export --platform web --output-dir dist-e2e` and serves it with `e2e/serve.mjs` (file → `.html` → `dir/index.html` → dynamic `[id].html` sibling → SPA fallback). Projects: `phone` 390×844 and `tablet` 820×1180; CI retries 1, trace on first retry. Workflow `.github/workflows/e2e.yml` (PRs + main) uploads `playwright-report/` on failure.
- `e2e/fixtures.ts`: auto `guard` fixture blocks every non-localhost request (recorded in `guard.externalRequests`) and fails on uncaught page errors except `KNOWN_PAGE_ERRORS` (React #418 hydration mismatch of the static export — known, pre-existing). Console warnings never fail. `seedSettings(page, { kidsMode })` seeds `localStorage["settings"]` (onboarding done, `en`).
- Specs: `onboarding` (skip / step-through, reload stays Home), `home-and-games` (Home sections, Games search, 2048 / Sudoku / Memory via UI, Settings rows), `kids-mode` (turn on via sheet, route lock + browser back, all 6 kid games — memory / odd-one-out / whack-mole / sliding-puzzle to the celebration — parent lock 1 s vs 3.2 s + reload, no external requests, `game_progress` / `achievements` / `analytics_hold_queue` unchanged).
- Selectors: roles + accessibility labels (keep `accessibilityLabel`s stable — renaming one breaks e2e). Kids progress stars and the lit Simon pad are only observable via opacity (helpers in the kids spec). No fixed sleeps except the parent-lock hold.

## Kids mode

Parent feature for ages 3–6 (Settings → Kids mode). The app stays a general-audience app on Google Play — do not change the Play target audience.
- State: `kidsMode` in `store/useSettingsStore.ts` (persisted) · `hooks/useKidsMode.ts` · `isKidsModeOn()` for non-React code.
- Route lock: `app/_layout.tsx` applies `decideRootRedirect()` (`utils/kidsMode.ts`, pure, tested) — while on, every route goes to `/kids`; while off, `/kids` goes Home. Kids area: `app/kids/_layout.tsx` (stops audio), `app/kids/index.tsx` (picture tiles, Android back = background), `app/kids/[id].tsx` (game host). Exit = `components/kids/KidsParentLock.tsx`, hold 3 s (`parentHoldState`).
- Games: registry `data/kidsGames.ts` (12, simplest first; tile colours cycle `kidsTile1…6`), each in `games/<id>/kids.tsx`. Six picture-only variants of adult games — whack-mole (Peekaboo), odd-one-out (Find it), memory (Pairs), cargo-catch (Catch), simon-says (Repeat), sliding-puzzle (Puzzle) — and six kids-only games that are NOT in the adult registry (their folders have no `index.tsx`): colouring (Colours; pictures from plain shapes in `games/colouring/pictures.ts`, no SVG), shadows (emoji silhouettes via `filter: brightness(0)`), counting (Count; dice-dot buttons), shapes (drag into outlines, `decideDrop`), dot-to-dot (Dots) and maze (seeded DFS maze in `utils/kidsMaze.ts`, also used by the e2e spec). Pure logic in `utils/kidsGames.ts` / `utils/kidsMaze.ts` (tests: `__tests__/kidsNewGames.test.ts`). Text inside drag surfaces sets `userSelect: "none"` (web ends a responder drag on text selection). No rules / countdown / timer pressure / score / losing; end = `components/kids/KidsCelebration.tsx`. **Rules: adult game files stay unchanged; kids variants never call `updateProgress` / `recordMatch`.**
- Central guards (tested in `__tests__/kidsMode.test.ts`): `captureAnalyticsEvent` no-op (nothing queued) + upload mode `hold`; `updateProgress`, `checkAndUnlock`, `updateStreak` write nothing; no review prompt, Play Games auto sign-in, `AchievementToast` or OTA dialog. Purchases, articles and links are unreachable via the route lock. Smoke: `__tests__/kidsGamesSmoke.test.ts`.
- Colors: `kidsBackground`, `kidsTile1…6`, `kidsOnTile` in every palette (AA checked in `themeContrast.test.ts`).

## Content

50 bundled articles in `data/content.json`: 44 free (all in en/cs/de; the 14 free Travel Tips + Health ones also in es/fr/it/pl/pt) + 6 Plus guides (en/cs/de). Served through `hooks/useContentItems.ts` which merges bundled data with optional remote sync cache (`store/useContentStore.ts`).

Remote articles come from **`content/feed.json`** (`{ version, items: ContentItem[] }`) fetched from raw.githubusercontent.com on `main` (override via `EXPO_PUBLIC_CONTENT_FEED_URL`). Publishing = commit to that file and bump `version`; `release-main.yml` ignores `content/**`, and `__tests__/content.test.ts` validates the feed in CI. App is fully offline without it. Sync respects `syncNetworkPolicy` (wifi_only / wifi_and_mobile / off) and has a 30-minute cooldown between syncs.

`utils/contentSync.ts` fetches and validates the feed (`parseContentFeed`); invalid items are dropped, remote items override bundled ones by id. Optional item fields: `image`, `plus` (boolean — an item is Plus only when it is exactly `true`, so feed articles stay free by default) and `sources` (`{ title, url }[]`, listed under the article when readable). The 6 Plus guides (`plus-*` ids) are en/cs/de only and exempt from the 8-language Travel Tips/Health rule. Destination articles use the id `destination-<destinationId>` and are linked from the destination card.

**Download before the flight:** `app/preflight.tsx` lists the four optional downloads (article feed, quiz packs for the app language, live rates, article images) with what is actually stored and one button that runs them all. `syncContent` / `syncQuizPacks` / `syncRates` take `{ force }` (manual refresh: skips cooldown and failure backoff, **never** the Online Sync policy); images go through `syncArticleImages()` in `utils/imageSync.ts` (download to `.part`, validate, move). A failed update never deletes content that already works offline. The sync bootstraps retry when the app returns to the foreground (`useForegroundRetry`, no timers, off in kids mode).

## Quiz pool (world quiz)

`games/quiz` plays a start-screen mode (`mix` default = 10 world + 5 aviation, `world`, `aviation`; `store/useQuizStore.ts`, AsyncStorage). Aviation questions are the 50 `quizQ*` locale keys; world questions are data:
- **Bundled:** `data/worldQuiz/<lang>.json` — 100 questions × 12 languages (`{ fallback, lang, questions: [{ answer, category, difficulty, explanation, id, options, question }] }`), loaded lazily via `data/worldQuiz/index.ts`. No `source`/`tags` in app data (never shown); provenance in `content/quiz/sources.json`.
- **Build script:** `node scripts/build-quiz-data.mjs <quizDir>` (the question-pipeline folder: `checked/*-batch-NN.json`, `bundled/`, `i18n/<lang>/` — every language with a folder there gets packs) regenerates bundled files + packs deterministically and Biome-formats them. Missing translation → English fallback / no packs, with a WARNING; `__tests__/worldQuizData.test.ts` fails on a fallback file. Never hand-edit the generated JSON.
- **Remote packs:** `content/quiz/<lang>/index.json` (`{ lang, packs: [{ id, file, count, bytes, sha256 }], version }`) + `pack-NNN.json` (≤ 250, never bundled ids) for all 12 languages (`QUIZ_REMOTE_LANGUAGES` in `utils/quizSync.ts`). Per-language `<lang>_drop` flags in the pipeline skip questions that give their answer away (or are region-sensitive) in that language. Publishing = re-run the script + commit (`release-main` ignores `content/**`). New waves append (pack assignment follows English order).
- **Sync:** `utils/quizSync.ts` (fetch/validate; each pack's text is verified against the index `sha256` via `utils/sha256.ts`; base URL `EXPO_PUBLIC_QUIZ_FEED_URL`, default raw.githubusercontent `main/content/quiz`) + `store/useQuizPackStore.ts` (fileStorage, hydration-gated, Online Sync policy, 24 h cooldown per language, ETag/304, 404 = not published, only new/changed-sha packs, invalid questions dropped) + `components/QuizSyncBootstrap.tsx`. Analytics: `quiz_pack_sync_result { result, packs }` only.
- **Selection:** `games/quiz/logic.ts` — `pickWithoutRepeats` (asked ids per language, capped at 2000, new cycle when exhausted), `shuffleOptions` (Fisher–Yates, answer index remapped). Quiz scoring / `updateProgress("quiz", score)` unchanged.

## Achievements

Defined in `data/achievements.ts` (57 achievements; every one mapped to a Play Games id in `data/playGamesAchievements.ts`; Play Console bulk-import source for the v1.6 set in `assets/play-store/achievements-v1.6/`). Categories: `player`, `quiz`, `relax`, `traveler`, `streak`, `special`. Checked in `store/useAchievementStore.ts` via `checkAndUnlock()`, which is called automatically after `updateProgress()`.

`useAchievementStore` tracks: `unlockedIds`, `newUnlockedIds` (cleared by `AchievementToast`), `totalFlights`, `totalRelaxSessions`, `articlesRead`, `soundsPlayed`, `lastActiveDate`, `streakDays`.

## Android release build

R8 minification + resource shrinking are on (`expo-build-properties` in `app.json`). Expo module classes (incl. `modules/play-games`) are kept by `expo-modules-core` rules; after adding a native library that uses reflection, verify the release build on a device (purchases, Play Games) and add `extraProguardRules` if something is stripped.

Play Console's "deprecated edge-to-edge APIs" notice (`setStatusBarColor`, cutout modes) originates in React Native core and Material Components, not app code — the app only sets the icon style (`StatusBar barStyle`), never a colour; it clears with upstream updates.

## Monetization (Plus + tips)

Google Play Billing via `expo-iap`, wrapped in `utils/billing.ts` (guarded: no-op without the native module). Products (Play Console one-time products): `flightmode_plus` (non-consumable, acknowledged), `tip_small` / `tip_medium` / `tip_large` (consumed). UI: `app/plus.tsx`. Plus perks today: themes `midnight` + `sunset` (`PLUS_THEMES` in `components/useColorScheme.ts`; they fall back to the system scheme without Plus, and per-scheme `Themed` overrides resolve via `baseScheme()` → `dark`), a profile badge, 4 breathing patterns in Relax (`utils/breathing.ts`: 4-7-8, coherent 5.5/5.5, physiological sigh 2+1/6, turbulence 4/6 — box breathing stays free + default; locked chips show `components/PlusBadge.tsx` and open `/plus`) and 6 Plus guides (`plus: true` articles; gating in `utils/plusContent.ts`: without Plus only the intro + "Read the rest with Plus" card, no `markArticleRead` / `article_finish`). Expert level packs are appended after the free levels of `runway-jam` / `nonogram` / `sun-moon` (levels flagged `plus: true`; pure gate `utils/plusLevels.ts`, picker hook `hooks/usePlusLevelGate.ts` → locked tap opens `/plus`, badge `components/PlusLevelBadge.tsx`). Plus content is unreachable in kids mode via the route lock. **Rule: never gate anything that is free today** — Plus only adds new extras. No receipt server: entitlement is trusted client-side (`ponytail:` note in `utils/billing.ts`).

Rating prompt: `utils/reviewPrompt.ts` — own dialog (Rate / Later / No thanks) opening the Play listing; shown on Home focus only (never during a game), online only, after 4+ app opens and 8+ games; Later waits 30 days, Rate / No thanks never ask again. Wording stays neutral (Play forbids steering only happy users to the store).

## Analytics

PostHog via `utils/analytics.ts`. Active only when `EXPO_PUBLIC_POSTHOG_KEY` is set (or `EXPO_PUBLIC_ANALYTICS_ENABLED=false` to disable). Anonymous-only: no person profiles, no geo, no session replay.

**Hard rules for analytics payloads:** never include personal data, exact location, flight number, or free-form user text. Offline UX must never depend on analytics upload success.

Event queue (max 100) is buffered until the PostHog sink is ready. `components/AnalyticsProvider.tsx` initializes PostHog; `components/NetworkStatusBootstrap.tsx` and `components/ContentSyncBootstrap.tsx` wire up network/sync lifecycle events.

## Shared Hooks

- `hooks/useTranslation.ts` — `t()` + language management
- `hooks/useProfileStats.ts` — derived stats from game + achievement stores (estimated-minutes uses the registry `estimatedTime` for every game)
- `hooks/useContentItems.ts` — merged content (bundled + remote)
- `hooks/useOTAUpdate.ts` — Expo OTA update integration
- `hooks/useHaptic.ts` — haptic feedback (tap, success, heavy, etc.)
- `hooks/useFadeIn.ts` — fade-in animation
- `hooks/useAnimatedPress.ts` — animated press feedback

## Release Automation (CI/CD)

GitHub Actions in `.github/workflows/`:

- **`ci.yml`** — on every push and PR: `npx tsc --noEmit` + `npx biome ci .` (lint errors fail, warnings don't) + `npm test`. This is the quality gate; keep it green.
- **`release-main.yml`** — on push to **`main`** (or manual `workflow_dispatch`): a `decide` job runs `scripts/release-lane.mjs` (diff against the last **successful** release run, safe fallback = build) and **auto-picks the release lane**; publish jobs run only on `main`:
  - **Build lane** (if any *breaking-sensitive* file changed: `app.json`, `app.config.*`, `eas.json`, `package.json`, `package-lock.json`, `babel.config.js`, `metro.config.js`, `plugins/**`, `modules/**`, `android/**`, `ios/**`) → `eas build --platform android --auto-submit --profile production` (native AAB + submit to the production track as draft; version code auto-increments via `autoIncrement`).
  - **OTA lane** (only JS/TS, translations, data, compatible assets changed) → `npm run ota:production` (derives the message from `CHANGELOG.md` `Unreleased`).
  - Requires the `EXPO_TOKEN` repo secret.
- **`e2e.yml`** — Playwright E2E on PRs and main.
- **`static-analysis.yml`** — CodeQL (JavaScript/TypeScript, security-and-quality) on PRs, main and weekly; Dependency Review blocks PRs that add a dependency with a high/critical advisory. No AI tokens or secrets.
- **`.github/dependabot.yml`** — Dependabot opens grouped monthly update PRs (root npm, `services/flight-lookup`, GitHub Actions); never auto-merged. All majors, the SDK-pinned packages (react, react-native and its native libraries — React must equal RN's built-in renderer) and the lint toolchain (Biome / Ultracite) are ignored — those upgrades are manual. An npm PR merged to main goes down the Build lane.
- **Code review** is done by **GitHub Copilot** (enabled in repo settings → Rules) guided by `.github/copilot-instructions.md` (review checklist first; keep it under ~4,000 characters — Copilot code review reads only the start). There is no Claude review workflow.
- `release-main.yml` ignores `.github/**`, `.githooks/**`, `**/*.md`, `content/**`, `docs/**`, `services/**` (no app release for CI, content, website or Worker changes).

**Implication: merging to `main` auto-releases.** So the OTA-vs-native-build safety decision is automated — you never need to hand-pick. Just make sure `CHANGELOG.md` `Unreleased` is current before merging (the OTA lane uses it as the update message). To release without merging to main, or to test first, use `npm run deploy:internal` (build → internal testing track → pre-launch report).

## OTA Publish Rules

- Publishing happens automatically via `release-main.yml` on push to `main` (see above). Manual `npm run ota:preview` / `npm run ota:production` is for out-of-band publishes.
- Update `CHANGELOG.md` `Unreleased` section **before** merging/publishing — the scripts derive the EAS message from it.
- OTA is safe only for JS/TS, translations, compatible asset fixes — never for native dependency or `app.json` changes. The `release-main` `decide` job enforces this automatically by routing native/config changes to a full build instead of OTA.

## Known Debt

Tracked as **Biome warnings** (not errors) so they're visible on every `npm run check` without blocking CI:

- Hook dependency gaps (`useExhaustiveDependencies`) — fix deliberately, file by file; autofixes change behavior
- Index-based list keys (`noArrayIndexKey`)
- Cognitive-complexity hotspots in long-lived game loops (`noExcessiveCognitiveComplexity`)
- `any` in `useAudioStore`

Don't fix these silently during unrelated work.

## Documentation Rules

After any change affecting product behavior, UX flow, feature scope, or data model — update:
- `documents/app-status-and-changelog.md` (as-is snapshot + dated changelog)
- `documents/todo-and-improvements.md` (backlog/priorities)
- `CHANGELOG.md` (`Unreleased` section, Keep a Changelog format)

Never create additional overlapping status docs.

## Product Vision

**North star:** Be the first app people download before a flight — the default offline companion.

**Success metrics (not vanity):**
- Retention: does user return for next flight?
- Session time: how long during a flight?
- Repeat use: 2+ sessions per user

**Decision filter for every feature:** "Does this help the user survive the flight?" If no — don't build it.

### Roadmap phases

**Phase 1 — Not Boring (current)**
Goal: user stays engaged 10–20 minutes.
- Polish 3–5 core games
- Good feedback loops, replay value, haptics
- Unified game UX (GameResult, streaks, best scores)

**Phase 2 — Useful (next)**
Goal: user opens app *before* the flight.
- Destination content, airport tips
- "Download before flight" flow
- Smart recommendations without backend

**Phase 3 — Habit**
Goal: automatic behavior — "I'm flying → I open FlightMode"
- Streaks, daily challenges
- Better personalization
- Content updates via the `content/feed.json` feed

**Phase 4 — Monetization**
Only after retention is proven.
- Premium: more games, content, audio
- Affiliate post-landing: hotels, activities
- No ads, no paywalls on core UX

**Phase 5 — Scale**
- More content, languages, destinations
- Better onboarding

### Anti-patterns to avoid
- Too many features → kills focus
- Monetization too early → kills growth
- Complexity → users don't get it
- Any feature that requires internet for core gameplay
