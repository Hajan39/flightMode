# Flight Mode: TODO & Improvements

Toto je hlavni dokument pro dalsi praci.
Obsahuje pouze veci, ktere jsou aktivni, navrzene nebo cekaji na schvaleni.

## 1. Prioritized TODO

### P0 (aktivni)

- **Podpis OTA aktualizaci (owner, doporuceno)**: dnes muze kdokoli s `EXPO_TOKEN` / pristupem k Expo uctu poslat JS vsem uzivatelum bez Play review. Zapnout expo-updates code signing (`npx expo-updates codesigning:generate`, certifikat do repa + `updates.codeSigningCertificate` v `app.json`, privatni klic jen jako GitHub secret), `EXPO_TOKEN` nahradit robot tokenem s minimalnim opravnenim; vyzaduje nativni build
- **Dependabot (owner)**: GitHub → Settings → Advanced Security → zapnout „Dependabot alerts" a „Dependabot security updates" (verzove updaty bezi samy podle `.github/dependabot.yml`, mesicne, seskupene; PR nikdy nemergovat bez zelenych checku — npm PR v mainu = nativni build)
- **Expo SDK 58 / 1.9.0 — overit na zarizeni pred rolloutem**: nakup Plus + tip, Play Games prihlaseni a achievementy, notifikace, zvuky v Relaxu, naklon (tilt-balance, box-breaker, maze-muncher), tahani (cargo-blocks, sky-match, word-search, sky-defense — meri pozici desky pres ref), scroll v onboardingu / destinacich / frazniku, layout animace (reanimated 4.7)
- **Git hooky**: v kazdem klonu jednou spustit `git config core.hooksPath .githooks` (pre-commit = Ultracite na zmenenych souborech, pre-push = tsc + Jest)
- **Copilot code review**: v GitHub repozitari zapnout Settings → Rules → Rulesets → New branch ruleset (main) → "Automatically request Copilot code review"; smazat secret `CLAUDE_CODE_OAUTH_TOKEN` (uz se nepouziva)
- **World quiz (pool otazek)**: 1) nativni korektura prekladu pribalenych 100 otazek ve vsech 11 jazycich a cs/de serveroveho poolu (AI psane i kontrolovane); 2) vlny poolu: 1 000 (hotovo, 1 100 vc. pribalenych) → 3 000 → 10 000 — nove davky jako dalsi `checked/<SET>-batch-NN.json` (pripojuji se na konec, existujici packy se nemeni), pak `node scripts/build-quiz-data.mjs <quizDir>` a commit `content/quiz/**` (bez release); od ~3 000 zvazit `ASKED_HISTORY_CAP` a velikost `quiz_packs` souboru; 3) vzdalene packy pro dalsi jazyky (es/fr/it/pl/pt, pak ja/ko/zh/hi) — `QUIZ_REMOTE_LANGUAGES` + preklad poolu; 4) overit na zarizeni start obrazovku, "Vedeli jste?" kartu s velkym pismem a stazeni packu na pomale Wi-Fi

- **Vyhledani letu (owner kroky, navod `services/flight-lookup/README.md`)**: 1) registrace API.Market + AeroDataBox free/trial plan, overit base URL / hlavicku `x-api-market-key` / format odpovedi na prvnim realnem volani a prenahrat fixture `__tests__/helpers/aerodataboxFixtures.ts`; precist Terms of Use cl. 5 (cache) a pripadne zkratit `CACHE_MAX_SECONDS`; 2) Cloudflare: KV namespace → repo variable `FLIGHT_LOOKUP_KV_ID`; 3) GitHub secrets `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`; 4) spustit workflow Deploy Flight Lookup Worker; 5) Worker secret `AERODATABOX_API_KEY`; 6) EAS env `EXPO_PUBLIC_FLIGHT_LOOKUP_URL` jen pro preview/development → `npm run deploy:internal`; 7) **pred produkci prejit na placeny komercni plan**, zvednout `UPSTREAM_DAILY_CAP`, pak pridat promennou i do production prostredi
- ~~**Privacy policy**~~ — schvaleno a publikovano 2026-10-28: `docs/privacy/` (GitHub Pages, https://hajan39.github.io/flightMode/privacy/), odkaz v Settings; zbyva: zapnout GitHub Pages (Settings → Pages → main /docs) a vlozit URL do Play Console (App content → Privacy policy)
- **Promo web** (`docs/`, en + cs): sdilet na AlternativeTo / Product Hunt / Reddit (r/androidapps, r/travel) / ceske cestovatelske skupiny; po realnych screenshotech z telefonu nahradit web screenshoty
- **Play Console achievementy**: popisy Word Solver / Word Master / Sudoku Master / Snake Charmer / High Scorer / Slide Master se zmenily — znovu exportovat (`scripts/export-pgs-achievements.mjs`) a aktualizovat v Play Console
- **PostHog**: `app_error.error_message` prejmenovano na `error_code` — upravit dashboardy; v projektu zapnout discard client IP
- ~~**Pristupnost her**~~ — hotovo 2026-10-26 (kolo 4); zbyva overit TalkBack/VoiceOver na zarizeni a odd-one-out pauzu. Puvodne: obal `A11yOverlayScope` (`components/A11yOverlayScope.tsx`) zavest do her, aby TalkBack necetl desku pod PassDevice/pauzou ("neprozrazuj"); auto-pauza pri prechodu do pozadi pro casovane hry
- **Overit na zarizeni (kolo 4)**: flight karta je tlacitko s vnorenym X (ctecka muze slouci), Snake vzhled po zmene pozadi, auto-pauza pri prepnuti aplikace
- ~~**Pristupnost**~~ (hotovo kolo 4): Solitaire a Mahjong nepouzitelne se ctecka obrazovky (karty/kameny bez role/labelu), Sky Match / Cargo Blocks jen gesta
- ~~Sibenice — ostatni jazyky~~ — hotovo 2026-10-26 (realna slova s diakritikou ve vsech jazycich, `games/duel-hangman/words.ts`)
- **1.5.1 overit na zarizeni**: release build je nove minifikovany (R8) — otestovat nakup Plus/tip jar a Play Games prihlaseni + odemceni achievementu; na tabletu otoceni displeje a Turbulence Test na sirku (smer naklonu)
- ~~sjednotit 8 multiplayer her na sdilene komponenty + design tokeny~~ — hotovo 2026-09-13 (`components/multiplayer/`, `recordMatch` konvence)
- ~~fallback clanku na EN pro jazyky bez lokalizace~~ — hotovo 2026-09-13
- ~~support e-mail~~ — hotovo 2026-10-05: `flightmode.app@proton.me` (settings + privacy policy); stejnou adresu nastavit jako kontakt vyvojare v Play Console
- **Expo SDK 57**: overit EAS preview build (`--profile preview`) na zarizeni pred rolloutem Play draftu — reanimated 4.5 layout animace, `withPlayGames` plugin, notifikace, audio
- Travel tools follow-upy: bundlovane kurzy v `data/currencies.ts` jsou jen offline baseline (live sync z open.er-api.com), presto `ratesAsOf` obcas obnovit; `utcOffsetMinutes` fallback ignoruje DST (Intl cesta je DST-aware); zvazit per-destinaci polozky checklistu; pridat `zh` do frazniku (dnes 24 jazyku destinaci, cinstina chybi, protoze zadna bundlovana destinace neni v Cine)
- Nove MP hry: otestovat `split-duel` otoceny panel na Androidu i iOS (transform 180° + hit-testing) — jedina vec, kterou nelze overit bez zarizeni
- ~~Seat Neighbor otazky do zbylych 9 jazyku~~ — hotovo 2026-09-14 (vsech 12 jazyku)
- ~~post-landing rezim, jetlag notifikace, checklist per destinace, Category Blitz, domaci mena~~ — hotovo 2026-09-14
- Zbyvajici clanky (30 z 44, hlavne Destinations) prelozit do es/fr/it/pl/pt; pak zvazit ja/ko/zh/hi
- Dalsi napady na 2P hry, ktere nevznikly: Tug of War (split-screen, ciste JS) a Word Chain (vyzaduje slovniky per jazyk, proto odlozeno)
- `tilt-balance` overit na zarizeni: citlivost naklonu, orientace os na Androidu vs iOS, chovani bez senzoru (web/simulator) — fyzika je otestovana jednotkove, ale kalibrace chce realny telefon

- ~~logicke hry s urovnemi (rozvoj logickeho mysleni)~~ — hotovo: `runway-jam` (Rush Hour, 12 levelu, BFS-verifikovane),
  `nonogram` (picross, 10 puzzlu, line-solver dokazuje guess-free resitelnost), `sun-moon` (Takuzu, 12 levelu,
  presne 1 reseni per level). Kazdy level overen solverem v unit testech. Follow-up napady: dalsi level packy
  (levely jsou data-only), hint system, denni logicka vyzva.

- ~~pridat explicitni analytics consent/opt-out UX~~ — hotovo: toggle v Settings > Privacy
- ~~achievement tiery pro sky-defense a air-traffic-control~~ — hotovo: Sky Guardian/Commander (100/500+), Tower Operator/Air Boss (150/500+)
- ~~GameRules emoji regex debt~~ — hotovo: `/^\p{Extended_Pictographic}/u`
- ~~pauza v quiz a sky-math~~ — hotovo: GamePauseOverlay + GameControls zapojeny do obou her
- ~~Home empty-state pro noveho uzivatele~~ — hotovo: welcome card s CTA na Games tab
- ~~achievement_unlocked analytics event~~ — hotovo: `checkAndUnlock()` posila event pro kazdy novy unlock
- udelat game quality pass napric vsemi 19 hrami: smysluplnost, obtiznost, delka session, opakovatelnost, jasnost pravidel a mobile ergonomie
- rozdelit hry do rozhodovacich skupin: `keep`, `tune`, `rework`, `maybe remove/replace`
- dokoncit kalibraci metadata her (`difficulty`, `estimatedTime`, `category`, `isDailyChallenge`, `isPlayTogether`) podle realneho gameplaye, ne jen podle nazvu hry
- doladit Games discovery podle realneho pouzivani po prvni implementaci intent filtru: quick, play together, longer/deep
- zkontrolovat, ze analytics payloady neobsahuji flight number, presnou lokaci, email, jmeno ani volny text
- rozhodnout, jestli PostHog SDK offline persistence staci, nebo jestli pridat vlastni SQLite event queue

- online feed `content/feed.json`: 365 pruvodcu (2026-10-05). Zamerne vynechane kvuli aktualnim cestovnim varovanim: Rusko, Belarus, Ukrajina, Haiti, Venezuela, Libye, Sudan, Jizni Sudan, Somalsko, Mali, Burkina Faso, Niger, Cad, SAR, DR Kongo, Myanmar, Afghanistan, Iran, Irak, Syrie, Jemen, Izrael/Palestina, Libanon — doplnit az se situace zmeni. Pruvodci jsou AI-psani: pred publikaci na main projit nahodny vzorek (fakta se meni).
- Explore pri stovkach clanku: pridat `region`/`country` do feedu a filtr podle regionu + hledani podle zeme; zvazit preklad pruvodcu do es/fr/it/pl/pt (dnes jen en/cs/de, ostatni jazyky vidi EN badge)
- F-Droid: zatim ne (viz shrnuti 2026-10-05) — vyzadovalo by FOSS flavor bez Play Services (PGS, Play Billing, FCM v expo-notifications), bez PostHog a expo-updates, OSS licenci repa a build ze zdrojaku na F-Droid serveru; prinos male publikum, monetizace jen pres dary

- **Play Billing — co je treba udelat v Play Console (bez toho nakupy nefunguji):** (1) Nastaveni > Platebni profil: zalozit merchant ucet (zdarma); (2) Monetizace > Produkty > Jednorazove produkty: vytvorit `flightmode_plus` (doporuceno ~3,99 EUR) a `tip_small` / `tip_medium` / `tip_large` (napr. 1,99 / 4,99 / 9,99 EUR), aktivovat; (3) nahrat build s `expo-iap` (build lane) do Internal testing a pridat license testery; (4) overit nakup, obnoveni na druhem zarizeni a opakovane spropitne. Do Data safety doplnit "Purchase history" (zpracovava Google).
- Plus follow-upy (jen nove veci, nic nezamykat): ~~expertni level packy pro runway-jam / nonogram / sun-moon~~ — hotovo 2026-11-07 (+12 / +10 / +10 levelu, solver-verifikovane, gating `utils/plusLevels.ts`); dalsi ambientni zvuky, alternativni ikona aplikace
- Plus follow-upy (jen nove veci, nic nezamykat): expertni level packy pro runway-jam / nonogram / sun-moon (Plus obrazovka je uz zminuje — sloucit tu vetev pred vydanim), dalsi ambientni zvuky, alternativni ikona aplikace; Plus pruvodce nechat projit rodilym mluvcim (cs/de) a pripadne prelozit do es/fr/it/pl/pt; kontrola zdroju v `sources` pri kazde aktualizaci (odkazy CDC/FAA se meni)

- **Nalezy z kontroly na zarizeni (2026-10-06, Samsung, cs):** ~~nazvy destinaci v cestine anglicky (Tokyo, Paris, New York; "Ted v Tokyo" misto "v Tokiu")~~ — hotovo 2026-10-27: `data/destinationNames.ts` (mesto + zeme ve 12 jazycich), retezce s {{city}} v 1. padu; pravidla her v cs misi tykani/vykani (opravena jen cast); ~~nazvy her v popisech uspechu anglicky (Runway Landing, Sky Defense, Air Traffic Control)~~ — hotovo 2026-10-27 ve vsech 12 jazycich (test hlida); mrizka uspechu v profilu nevyuziva celou sirku; Play Games pri prvnim spusteni hned vyskoci s vyzvou k profilu (zvazit odlozeni az po onboardingu)
- lokalni release build na Windows: JDK 17 (~.jdksjdk-17), kratka cesta pres `subst X: C:Trask_devHAJAN` (CMake limit 260 znaku), `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`

### P1 (blizsi iterace)

- **E2E testy (Playwright, 2026-11-01)** — zaklad hotov: `e2e/` nad web exportem (onboarding + reload, Home/Hry/3 hry/Nastaveni, detsky rezim vcetne zamku, rodicovskeho zamku, soukromi a izolace postupu), `npm run e2e`, workflow `.github/workflows/e2e.yml` na PR. Navazne: pokryt dalsi hry, Relax, prevodnik a checklist; nativni E2E (Maestro) pro to, co web neukaze (Android zpet = pozadi, haptika, audio, senzory). Zjisteni z webu: tlacitko Zpet v prohlizeci z `/kids` opusti aplikaci (zamek trasy odpovi na `/` navratem v historii) — dospele obrazovky se neukazou, jen pro informaci.

- **Detsky rezim — navazujici kroky (2026-11-01)**: otestovat na realnem zarizeni s ditetem 3–6 let (velikost dlazdic, rodicovsky zamek drzenim 3 s, TalkBack pro rodice, Android zpet, otoceni na tabletu); ~~nove ciste detske hry (omalovanky, tvary)~~ — hotovo 2026-11-01 (barvy, stiny, pocitani, tvary, tecky, bludiste); na zarizeni overit siluety ve Stinech (`filter: brightness(0)` — iOS/Android new arch; bez filtru by byly barevne), tah v Bludisti a Tvarech (responder) a velikost poli 6×6 bludiste na uzkem telefonu (~60 dp pri sirce 360); dalsi napady: zvirata a jejich zvuky (bez textu), vice omalovanek; text Play listingu pro rodice (popsat Detsky rezim jako funkci pro rodice) — **NEmenit cilove publikum v Play Console** (aplikace zustava pro dospele / obecne publikum); zvazit zobrazeni vstupu i na Home (zatim jen Nastaveni)

- nalezy z device QA 2026-10-10 (neopraveno): Hadej slovo nevaliduje tipy proti slovniku (lze zadat libovolnych 5 pismen) a ma jen cs/de/en (kviz, Obrana nebe a cs/de Hadej slovo opraveny v 1.5.2); Letovy kviz a Hledani slov startuji bez odpoctu (u klidnych her OK)
- vyuzit centralni online/offline stav pro budouci analytics flush debug a Strapi sync gating
- navazat na novou retention event vrstvu (`app_open_count`, `second_session_started`, `first_session_completed`, `flight_setup_completed`) a postavit nad ni tydne vyhodnocovane D1/D7 dashboardy
- po nasazeni support CTA vyhodnotit funnel `support_opened -> support_clicked -> support_completed` a upravit copy/umisteni podle konverzi
- theme sweep napric hrami (nalez z game auditu 2026-07-05): ~15 her pouziva hardcoded barvy mimo theme paletu (typicky #ef5350/#cc4b5a cervene, #fff texty na tint pozadi, kvalita/difficulty barvy v runway-landing, sudoku, snake, word-guess, 2048, flight-path, ATC, sky-defense, minesweeper adjacency, higher-lower, odd-one-out, whack-mole, cabin-call, duel-emoji-find, cross-air-radar) — funkcni, ale nekonzistentni v dark/crazy tematech; zvazit pridani `error`/`errorSurface` tokenu do Colors.ts a jednorazovy sweep
- rozsireni local reminders z aktualni foundation (3h po flight setupu) na realny pre-flight ritual, az flight setup bude mit bud explicitni departure datetime, nebo offset pred odletem
- publikovat prvni Strapi article data podle potvrzeneho contractu: `title`, `category`, `body`, `readTime` nebo `read_time`
- otestovat article sync na realnych Strapi datech; public `find/findOne` uz vraci `200`, ale `/api/articles` je zatim prazdne
- overit, ze Home, Explore a Article Detail zobrazuji remote clanky a ze offline fallback zustava funkcni
- neposilat tajny Strapi API token do mobilni appky; pouzivat public read Articles nebo serverovy proxy endpoint
- overit UX sync nastaveni na Androidu: Wi-Fi only, Wi-Fi + mobile data, off
- rozsirit local cache strategii pro vetsi article assety, pokud clanky zacnou pouzivat remote media
- pripravit analytics QA/debug mode pro lokalni overeni eventu bez produkcniho sumu

- barevny vzhled: overit na zarizeni (stavovy radek nad barevnou hlavickou na Androidu, ikony v textu pravidel)
- detsky rezim: zvazit vlastni kreslene obrazky misto emoji (ikony jsou na male deti prilis strohe)
- sachy a dama: volba barvy proti pocitaci
- webova verze: overit na skutecnem iPhonu (testy bezi ve WebKitu, ne v iOS)
- denni hra: pridat dalsi hry do rotace (uroven musi vznikat jen z `useDailyRandom`; pozor na ruzne verze aplikace ve stejny den), pripadne serie dnu a historie vysledku
- **otevrene nalezy z auditu 2026-12-22** (z kodu, neopravene — vyzaduji rozhodnuti nebo zarizeni):
  - rozhodnuti vlastnika: `expo-insights` posila pri startu `APP_LAUNCH` na i.expo.dev bez ohledu na detsky rezim / Online Sync a neni v zasadach soukromi (odebrani = nativni build); PostHog pri startu nacita remote config i pri sync „Vyp."; OTA kontrola pres mobilni data; barva status baru nenasleduje motiv aplikace; kviz pri 404 indexu maze stazene balicky; smi explicitni tap stahovat pres mobilni data pri „jen Wi-Fi"?; Word Guess nevaliduje tipy proti slovniku (cs/de slovniky jsou GPL)
  - overit na zarizeni: Split Duel ve dvou (Android + iOS), Sky Defense zmensena plocha (bunky 30 dp na 360x640), hra Stiny na iOS (`filter: brightness(0)` pravdepodobne kresli cerny obdelnik), klavesnice prekryvajici obsah v checklistu / prevodniku (edge-to-edge)
  - hry: Sky Defense — karta „Spustit vlnu" prekryva spodni radky plochy ve fazi stavby; Flight Path — kolize pri spawnu ve stejnem rohu; cross-air-radar — tazeni pouziva `locationX/Y`; MatchResult „Tvuj rekord" v jine skale (duel-dice, air-radar, liars-dice); barvy hracu jako text ve svetlem motivu; stack-sort a memory kontrast; sky-match hvezda + specialni dlazdice; solitaire/mahjong — odchod sipkou zpet se nepocita jako prohra (serie vyher); Simon Says a Category Blitz bez auto-pauzy; „?" pravidla nepozastavi hru; texty pravidel (sky-defense radar, flight-path barvy, cabin-call, ATC); anglicke retezce ve sky-defense / flight-path / stack-sort a11y
  - obrazovky: editace pristaleho letu prepise puvodni zaznam v pasu; start s detskym rezimem muze kratce ukazat Home pred hydrataci nastaveni; `zen-master` se pocita pri Startu; denni vyzva se po navratu z pozadi neobnovi; OTA dialog po zmene jazyka; Relax — pauza z notifikace; a11y role u LanguageDropdown / ThemeDropdown; fallback UTC offsety Marrakes / Vancouver
  - z pruchodu v prohlizeci: toast s uspechem na 360x640 ~3 s prekryva tlacitka vysledku
  - pristupnost: Sudoku bunky, herni plochy tictactoe / connect4 / air-radar pro ctecku

### Next Implementation Slice: Game Quality

Goal: rozhodnout, ktere hry jsou dlouhodobe nosne, ktere potrebuji doladit a ktere maji nahradit lepsi opakovatelny gameplay.

Current signal from code audit:

- silne quick-session kandidaty: `reaction`, `tap-rush`, `runway-landing`, `cabin-call`, `sky-math`, `memory`
- silne play-together kandidaty: `duel-tictactoe`, `duel-dice`, `duel-connect4`, `duel-emoji-find`
- rizikove komplexni hry na mobile UX audit: `flight-path`, `sky-defense`, `stack-sort`, `cross-code-breaker`, `cross-liars-dice`, `duel-hangman`
- cast her nema sdileny `GameResult` konec, coz muze snizovat pocit uzavrene session a motivaci hrat znovu
- obtiznost v registru je potreba porovnat s realnou rampou ve hre; nektere hry maji vlastni difficulty/rampu, jine jen staticky label

Initial adjustments already applied:

- `reaction` zapisuje progress az po cele 5kolove session a ma vysledkovy overlay
- daily challenge pool je vic quick-session: pridane `tap-rush` a `sky-math`, vyrazeny delsi `quiz`
- `memory`, `cabin-call` a `air-traffic-control` maji realistictejsi `estimatedTime`
- `stack-sort` je oznaceny jako delsi a tezsi hra, protoze je pravidlove/mentalne narocnejsi nez bezny medium brain game
- Games tab ma prvni intent discovery vrstvu: all, quick, multiplayer a longer/deep hry
- karty her zvyraznuji daily challenge a play-together kandidaty ikonami, aby uzivatel rychleji pochopil proc by je mel otevrit
- ~~Games karty maji ztlumenou barevnost~~ — zmeneno 2026-12-28: barva podle hry, barevne filtry a obtiznost
- multiplayer metadata rozlisuji fyzicky zpusob hrani: `sharedScreen` pro hrani nad jednim displejem a `passAndPlay` pro stridani/predavani telefonu
- `duel-dice` ma prehlednejsi horni score strip pro aktualni hody a vysledkovou tabuli: scrollovatelny ranking, kompaktni radky a jasne oddelene vyhry/body
- `cross-air-radar` setup dovoluje pred potvrzenim oznacit, pretahnout a presunout uz polozenou flotilu
- `duel-tictactoe` ma volbu rezimu: klasicke 3x3 a rostouci 5+ piskvorky se startem 5x5, expanzi pri tahu na okraj az do 30x30, delsi `estimatedTime` a medium obtiznost

Decision groups for next pass:

- `keep`: `reaction`, `tap-rush`, `runway-landing`, `cabin-call`, `sky-math`, `memory`, `duel-tictactoe`, `duel-dice`, `duel-connect4`, `duel-emoji-find`
- `tune`: `quiz`, `air-traffic-control`, `stack-sort`, `cross-air-radar`
- `rework before promoting`: `flight-path`, `sky-defense`, `duel-hangman`, `cross-code-breaker`, `cross-liars-dice`
- `maybe remove/replace`: zatim nic bez dalsiho hrani; nejdrive dat komplexnim hram jasnejsi UX a konec session

Multiplayer layout groups:

- `sharedScreen`: `duel-tictactoe`, `duel-connect4`
- `passAndPlay`: `duel-dice`, `duel-emoji-find`, `duel-hangman`, `cross-air-radar`, `cross-code-breaker`, `cross-liars-dice`
- `crossDevice`: zatim nepouzivat jako realny app claim, dokud hra nema skutecny vicezarizeni flow

Audit checklist pro kazdou hru:

1. da se pochopit do 10 sekund bez otevreni dlouhych pravidel?
2. ma prvni session prijemny uspechovy moment do 30-60 sekund?
3. odpovida realna delka `estimatedTime`?
4. odpovida realna obtiznost labelu `easy/medium/hard`?
5. ma jasny konec, skore a duvod dat Play Again?
6. funguje pohodlne jednou rukou a na malem Android displeji?
7. ma opakovatelnost: nahoda, progres, mastery, duel dynamiku nebo kratky challenge loop?
8. neni pravidlove nebo vizualne moc narocna pro letadlo/offline casual kontext?

### Later Implementation Slice: Article sync (kod je Sanity, ne Strapi)

> Pozn. 2026-09-13: `utils/contentSync.ts` je implementovany proti **Sanity** (`EXPO_PUBLIC_SANITY_PROJECT_ID`), nikoliv Strapi — nize uvedene kroky o Strapi jsou zastarale a je treba je prepsat podle realneho backendu.

Strapi collection type: `Article`.

Required public fields:

- `title`: string, or localized object with at least `en`
- `category`: string, or localized object with at least `en`
- `body`: string, or localized object with at least `en`
- `readTime` or `read_time`: positive number in minutes

Accepted ID/version fields from Strapi:

- `id` or `documentId` is used as the app article id
- `updatedAt`, `publishedAt`, or `createdAt` is used as the sync version fallback

Validation steps:

1. publish 1-2 public Articles in Strapi
2. verify `https://cheerful-approval-7e0a5ca32d.strapiapp.com/api/articles` returns non-empty `data`
3. run the app with `EXPO_PUBLIC_STRAPI_CONTENT_URL=https://cheerful-approval-7e0a5ca32d.strapiapp.com`
4. verify Home recommendations, Explore list/search/filter/sort, and Article Detail read flow
5. turn sync off and verify bundled articles still render offline

### P2 (stredni horizont)

- vyhledani letu — dalsi faze: live status (zpozdeni, gate, zruseni) pro let v den odletu; vyzaduje jine cachovani (minuty, ne dny), placeny plan a promyslet notifikace; vyber spravneho useku u vicesegmentovych letu (Worker vraci `legCount`, app zatim bere prvni usek)

- smart recommendations podle delky letu, typu aktivity, lokalu a historie pouziti
- destination packs podle cilove destinace
- airport detection jako explicitni opt-in pres Expo Location
- relax pillar expansion: dalsi breathing presets (`sleep`, `reset`, `calm`)
- content collections pro Explore (tematicke bloky podle use-case letu)
- profile progression polish (session summary framing, milestone clarity)

### P3 (pozdejsi roadmap)

- premium unlock: vsechny hry, vsechny clanky, dalsi audio
- affiliate integrace po pristani: Booking.com, GetYourGuide
- local notifications: flight reminder, content download reminder, comeback prompt
- advanced personalization
- dalsi UX polish multiplayer discovery flow
- vybrat 1-2 retention experimenty (napr. continue playing)

## 1b. Google Play Games (PGS) + Sidekick — plan (native, follow-up po 1.3.0)

**Sidekick (bez kodu, hned):** v Play Console pri uploadu 1.3.0 AAB zapnout "Sidekick is on by default"
(Testing > Advanced settings > Play Games Sidekick), vyplnit Sidekick SDK registracni formular
(schvaleni ~1-2 tydny). Ziska overlay utility (screenshot, nahravani, streaky). Splnuje Level Up vyzvu.
Podminky splneny: minSdk 24 (>=23), release je AAB.

**Plne PGS propojeni (sign-in + achievementy):**

**HOTOVO (kod-strana, inertni scaffolding — commitnuto, tsc+testy zelene):**
- `utils/playGames.ts` — guarded wrapper: `initPlayGames()` (silent sign-in), `unlockPlayGamesAchievement()`,
  `showPlayGamesAchievements()`, `isPlayGamesAvailable()`. Nativni modul se resolvuje **dynamicky za behu**
  (`require` v try/catch), takze v Expo Go / iOS / web / soucasnem release buildu je to **cisty no-op**
  a nikdy nespadne. → NEpridavame zatim nativni balik do `package.json`, aby to nerozbilo release build.
- `data/playGamesAchievements.ts` — mapa `localAchievementId -> Play ID` (vsech 30 achievementu, zatim `null`).
- `store/useAchievementStore.ts` — po lokalnim unlocku fire-and-forget push do PGS (`void unlock...`), guarded.
- `components/PlayGamesBootstrap.tsx` — silent sign-in on launch (mounted v `app/_layout.tsx`, no-op bez modulu).
- `modules/play-games/` — lokalni Android-only Expo modul (Kotlin nad Play Games v2): sign-in, unlock/
  increment achievement, overlay. New-Arch-safe, autolinkovany z `./modules`. `resolveNativeModule()`
  v `utils/playGames.ts` ho bere pres `requireNativeModule("PlayGames")`. Kotlin/Gradle build overitelny
  az v nativnim buildu (`:play-games:compileDebugKotlin`).
- `plugins/withPlayGames.js` — Expo config plugin: pridava `app_id` string, manifest meta-data
  `com.google.android.gms.games.APP_ID` a **gradle dependency `play-services-games-v2:21.0.0`**
  (zalinkuje SDK do AAB). Realne app id `944569415010` ve `app.json` `extra.playGamesAppId`.
  → SDK je v produkcnim AAB (splnuje Play gate) + v2 auto-init = automaticky sign-in pri startu.
  **No-op kdyz app id chybi** → nerozbije prebuild.
- `__tests__/playGamesAchievements.test.ts` — hlida ze mapa nedivergovala od `data/achievements.ts`.

**ZBYVA (vyzaduje tvoje kredencialy + dev build — nelze udelat ze sandboxu):** viz `documents/play-games-setup.md`.
Shrnuti: (1) Play Console PGS projekt + OAuth 2.0 klient se SHA-1 z app-signing klice; (2) nadefinovat
30 achievementu a jejich `CgkI...` ID doplnit do `data/playGamesAchievements.ts`; (3) doplnit numericke
app id do `app.json` `extra.playGamesAppId` + pridat `"./plugins/withPlayGames"` do `plugins`; (4) vyresit
nativni modul (New-Arch-safe: bud vlastni nativni modul, nebo maintained balik) a napojit v
`resolveNativeModule()`; (5) overit `eas build --profile development` + dev client na zarizeni s Play Store.
Vse guarded — PGS vypadek nikdy nesmi shodit offline UX. Nikdy nespoléhat na Expo Go (PGS tam nefunguje).

## 2. Proposed Improvements (cekaji na schvaleni)

- flight utility naming/UX pass (bez API integrace)
- harmonizace rules textu napric vsemi hrami (voice & tone pass v EN/CS)
- jemne zrychleni Home perceived performance (animace/first paint tuning)
- dokoncit UI consistency pass napric remaining screens (duplicitni titulky, spacing, helper copy)

## 3. Out of Scope (aktualne)

- auth a povinne uzivatelske ucty
- flight API integration jako core requirement
- sitovy multiplayer
- monetization features v Phase 1
- MMKV migration
- NativeWind migration
- online-only gameplay nebo online-only content jako hard dependency

## 4. Prioritization Rule

Kazdy navrh hodnotit pres:

1. posiluje to travel assistant + offline entertainment loop?
2. drzi to offline-first charakter?
3. pomaha to retenci, product learning nebo predletove/prubezne pouzitelnosti?
4. snizuje to slozitost nebo aspon nevytvari novy drift?
5. funguje to s online funkcemi jako optional sync, ne jako povinna zavislost?

## 5. Workflow Rule

- nove navrhy a napady zapisovat sem jako "Proposed Improvements"
- po schvaleni presunout do `P0/P1/P2`
- po dokonceni odstranit z TODO a zaznamenat do `documents/app-status-and-changelog.md`
- webova aplikace (`docs/app`): overit na skutecnem iPhonu (instalace, offline, zvuk se zamcenym displejem); povoleni pohyboveho senzoru na iOS webu pro hry na naklaneni; automaticky build pri vydani
