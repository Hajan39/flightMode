# Flight Mode: App Status & Changelog

Toto je hlavni source-of-truth dokument pro to, jak aplikace vypada ted.
Pouzivej ho misto starsich roztristenych status dokumentu.

## 1. Current Status (As-Is)

### Produktovy fokus

Flight Mode je contextual travel assistant + offline entertainment system pro cestujici v letadle.

Aktualne je nejsilnejsi implementovana vrstva:

- offline mini hry
- relax a ambient audio
- static travel content
- jednoduchy flight progress tracker
- local profile stats a achievements

### Co aplikace umi ted

- onboarding s vyberem jazyka
- tabs: Home, Games, Explore, Relax
- profile + achievements + local stats
- settings kompaktne seskupene na app preferences, article sync a support
- 54 offline miniher s centralni registry v `data/games.ts` (nejnovejsi: Mahjong, Palubni trojky / match-3, Nakladani kufru / blokova skladacka, Pasians / Klondike); 11 her pro vice hracu nad sdilenymi komponentami `components/multiplayer/`
- stav letu online: pokud je u letu platne cislo letu (IATA/ICAO), karta letu na Home ukaze tlacitko „Stav letu na Googlu", ktere otevre vyhledavani Google v prohlizeci (`utils/flightStatusLink.ts`); zadne API ani scraping, event `flight_status_opened` jen s `phase`
- cestovni nastroje offline: checklist per let (`app/checklist.tsx`), lokalni cas v destinaci + jet-lag karta na Home, fraznik 24 jazyku (`app/phrasebook.tsx`), prevodnik men a jednotek (`app/converter.tsx`)
- 50 clanku v `data/content.json` (44 free + 6 Plus pruvodcu en/cs/de se zdroji v poli `sources`)
- content lokalizace kompletni pro `en/cs/de`; ostatni jazyky vidi clanky anglicky s badge `EN` (drive 0 clanku)
- UI translation keys jsou kompletni napric vsemi podporovanymi jazyky (`en/cs/de/es/fr/hi/it/ja/ko/pl/pt/zh`)
- games search + category filtry + intent filtry pro quick, play together a longer/deep hry
- home dashboard s daily challenge, play together a flight utility kartou; navic flight-aware sekce "Games for your flight" (hry podle zbyvajiciho casu letu), "Jump back in" (naposledy hrane hry) a CTA na pre-flight readiness screen
- pre-flight readiness screen (modal): potvrzeni offline dostupnosti (hry/clanky/relax s pocty), stav site a pri online rucni "Download latest content"
- relax: breathing (box breathing zdarma + 4 Plus vzorce: 4-7-8, koherentni, fyziologicky povzdech, turbulence; `utils/breathing.ts`) + ambient audio + sleep timer
- FlightMode Plus (jednorazovy nakup): temata Midnight/Sunset, odznak v profilu, 4 dechove vzorce, 6 Plus pruvodcu (`plus: true` v `data/content.json`, bez Plus jen uvod + karta "Read the rest with Plus"; `utils/plusContent.ts`), v textu i expertni level packy (Runway Jam / Sky Pixels / Sun & Moon — pridava jina vetev); nic z free verze se nezamyka
- detsky rezim (3–6 let, zapina rodic v Nastaveni): uzavreny prostor `app/kids/*` s 12 hrami (6 obrazkovych variant dospelych her + 6 ciste detskych: omalovanky, stiny, pocitani, tvary, tecky, bludiste), odchod jen pres rodicovsky zamek (drzet 3 s); bez analytiky, nakupu, odkazu a zaznamu postupu
- PostHog SDK foundation pro anonymni produktovou analytiku, pokud je nakonfigurovany `EXPO_PUBLIC_POSTHOG_KEY`
- Expo Network foundation pro online/offline stav v root bootstrapu
- article sync: staticky feed `content/feed.json` z verejneho GitHub repa (zdarma, bez backendu), persisted cache, fallback na bundled `data/content.json`; karta destinace odkazuje na clanek `destination-<id>`
- zakladni eventy: `app_open`, `onboarding_complete`, `flight_added`, `flight_edited`, `game_start`, `game_finish`, `article_open`, `article_finish`, `relax_start`, `relax_finish`, `audio_play`, `audio_stop`, `settings_open`, `profile_open`, `home_action_open`, `home_recommendation_open`, `content_search_changed`, `content_filter_changed`, `content_sort_changed`, `network_status_changed`, `content_sync_start`, `content_sync_success`, `content_sync_failed`
- retention eventy: `second_session_started`, `first_session_completed`, `flight_setup_completed`
- reminder eventy: `reminder_scheduled`, `reminder_permission_denied`, `reminder_opened`
- support funnel eventy: `support_opened`, `support_clicked`, `support_completed`

### Co aplikace ted nema

- auth nebo uzivatelske ucty
- publikovana Strapi article data potvrzena proti realnemu backendu
- custom SQLite analytics event queue
- flight API integraci v produkci (volitelne "Doplnit" podle cisla letu existuje, ale je vypnute, dokud build nenastavi `EXPO_PUBLIC_FLIGHT_LOOKUP_URL`; jen letovy rad, bez live statusu)
- airport detection nebo location permissions
- sitovy multiplayer
- serverovou personalizaci
- monetization/premium unlock nad ramec FlightMode Plus (jednorazovy nakup: temata Midnight/Sunset, odznak v profilu, expertni level packy pro Ucpanou ranvej / Nebeske pixely / Slunce a mesic — nic z free verze se nezamyka)

### Dulezite implementacni fakty

- Expo Router + Zustand stores
- persistence pres AsyncStorage (`zustand/persist`)
- audio runtime pres `expo-audio`
- PostHog provider je zabaleny v `components/AnalyticsProvider.tsx`
- analytics helper je v `utils/analytics.ts` a payloady nesmi obsahovat osobni data, presnou lokaci ani flight number
- Explore analytics neposila hledany text, jen anonymni stav/delku dotazu a typ interakce
- network state je neperzistovany v `store/useNetworkStore.ts` a inicializovany pres `components/NetworkStatusBootstrap.tsx`
- article sync cache je v `store/useContentStore.ts`, normalizace endpointu v `utils/contentSync.ts`, a app cte clanky pres `hooks/useContentItems.ts`
- Strapi se pouziva pouze jako volitelny zdroj clanku; hry, relax, flight utility, profile, settings a dalsi app data zustavaji lokalni
- article sync endpoint je volitelny pres `EXPO_PUBLIC_STRAPI_CONTENT_URL` nebo `EXPO_PUBLIC_CONTENT_SYNC_URL`; `EXPO_PUBLIC_STRAPI_CONTENT_URL` muze byt Strapi root nebo primo `/api/articles`; bez endpointu app zustava ciste bundled/offline
- app neobsahuje Strapi API token; pro public clanky preferujeme povolit public read endpoint, pripadne pouzit serverovy proxy endpoint, aby se tajny token nikdy neposilal do klienta
- local reminders jsou zapnute pres `expo-notifications`: root bootstrap konfiguruje Android channel a response listener; flight setup planuje reminder relativne k odletu (preferuje 3h pred odletem, fallback 30min pred odletem, jinak +5 min od ulozeni)
- potvrzeny Strapi Article contract pro app sync je `title`, `category`, `body` a `readTime` nebo `read_time`; textova pole mohou byt plain string nebo lokalizovany objekt s aspon `en`
- aktualni Strapi Articles endpoint `https://cheerful-approval-7e0a5ca32d.strapiapp.com/api/articles` vraci `200`, ale zatim `data: []`; sync proto zustava na bundled fallbacku, dokud nebudou publikovane clanky; Strapi overeni neni aktualni hlavni fokus
- content sync respektuje persisted user setting `syncNetworkPolicy`: Wi-Fi only, Wi-Fi + mobile data, nebo off; default je Wi-Fi only
- analytics runtime byl uzivatelsky overeny; analytics opt-out toggle je dostupny v Settings pod sekcí Privacy; default je zapnuto (anonymni, bez osobnich dat)
- vsech 44 bundlovanych clanku v `data/content.json` bylo rozsireno z 56–237 slov na 350–415 slov (EN), ekvivalentne v cestine a nemcine; kazdy clanek ma strukturovane sekce (must-see, jidlo, doprava, prakticke tipy, vylety) pro kvalitatnej offline cteni
- game quality pass zacal prvni kalibraci: `reaction` ma jednotny konec session, `duel-dice` ma prehlednejsi horni score strip a vysledkovou tabuli, `duel-tictactoe` ma volbu 3x3 a rostoucich 5+ piskvorek, `cross-air-radar` dovoluje pred potvrzenim presouvat polozenou flotilu, daily challenge pool preferuje kratke hry, Games tab ma intent discovery se ztlumenou barevnosti a cast metadata byla upravena podle realne delky/obtiznosti; multiplayer metadata uz rozlisuji shared-screen a pass-and-play flow
- PostHog se vypne bez `EXPO_PUBLIC_POSTHOG_KEY` nebo pri `EXPO_PUBLIC_ANALYTICS_ENABLED=false`
- PostHog options pouzivaji anonymous-only nastaveni: `personProfiles: "never"`, `disableGeoip: true`, bez autocapture, surveys, remote config a session replay
- offline-first je zakladni constraint

## 2. Target Architecture

### Mobile app

- Expo + React Native + TypeScript
- Expo Router navigation
- AsyncStorage pro settings, flight info a jednoducha persisted data
- PostHog pro anonymni produktovou analytiku
- budouci SQLite queue pro explicitni event retry model, pokud PostHog SDK persistence nebude stacit pro product needs
- Expo Network pro online/offline stav
- Expo FileSystem pro vetsi stazene content packy a assety
- Expo Location jen jako volitelny opt-in pro airport detection
- Expo Notifications jen pro budouci local notifications

### Backend/content

- Strapi jako planovany zdroj clanku, ne jako zdroj her nebo ostatnich app dat
- version check endpoint pro article updates
- local cache tak, aby app fungovala beze zbytku offline

### Analytics model

- eventy jsou anonymni produktove eventy bez loginu
- eventy nesmi obsahovat jmeno, email, presnou lokaci, flight number ani volny text od uzivatele
- upload probiha jen kdyz je dostupna sit a SDK/backend ho umi dorucit
- offline UX nesmi byt zavisle na uspesnem analytics uploadu

## 3. Roadmap

### Phase 1 (ted)

- dokoncit analytics consent/opt-out UX a payload privacy kontrolu
- udelat game quality pass napric vsemi 19 hrami a rozhodnout `keep/tune/rework/remove`
- zkalibrovat herni obtiznosti, delky session a Games discovery podle realne navratovosti
- navrhnout a pripadne pridat SQLite event queue/retry vrstvu, pokud bude potreba vetsi kontrola nez poskytuje PostHog SDK
- udrzet privacy policy a event payloady v souladu s anonymni analytikou

### Phase 2

- airport detection jako opt-in feature
- smart recommendations bez AI backendu
- destination packs podle cile nebo kontextu letu

### Phase 3

- premium unlock
- affiliate integrace po pristani

### Phase 4

- local notifications
- advanced personalization

## 4. Changelog

## 2026-12-29

- **Kreslene ikony misto emoji:** obrazky her, kameny, karty, nepratele, vozidla, cile cest i pravidla kresli ikony ze sady MaterialCommunityIcons (font uz v aplikaci byl, velikost se nemeni). Tabulka `constants/Pictures.ts`, komponenta `components/PictureText.tsx`; data, ulozene hry a denni urovne zustaly beze zmeny (emoji je jen klic). Emoji zustavaji v Hledani emoji, Turbulentnich pribezich a detskem rezimu.
- Barva hry i pri hrani (Pexeso, Reakcni cas, Hledani min, Letove trasy, Letova matika, Pristani) a barevne ikony v Nastaveni, Prevodniku, Destinacich, Plus a na uvodnich obrazovkach.

## 2026-12-28

- **Barevny vzhled cele aplikace:** kazda z 54 her ma vlastni barvu a obrazek (`constants/GameLooks.ts`), spolecne dily (hlavicka, `GameHero`, `LookButton`, pauza, vysledek, priprava hracu) si je berou samy pres `useGameLook()`. Barevne karty a ikony (`components/IconBadge.tsx`) na Domu, Hry, Objevuj, Relax, Profil a Pripravenost na let. Nahrazuje drivejsi rozhodnuti o ztlumenych kartach her. Funkce beze zmeny.
- **Sachy a dama ukladaji rozehranou partii** (`store/useSavedMatchStore.ts`, jen tahy; pozice se prehraje pres `utils/savedMatch.ts`). Po dohrani se smaze, novou partii ji nahradi az prvni tah.
- **Denni hra jde dohrat jen jednou:** bez restartu a opakovani, po dohrani se misto hry ukaze vysledek (`components/DailyDone.tsx`). Nedohrana se po navratu tentyz den otevre tam, kde skoncila, s pozastavenym casem (`useDailySave`, vsech 7 her). Odchod z denniho Mahjongu uz nezapise nulu.
- **Minigolf:** kolem jamky je mirny spad (`SLOPE_R`), pomaly micek v jeho dosahu vzdy sjede do jamky, rychly prejede.
- **Minigolf ma 90 jamek** (drive 18): 72 novych navrhl `scripts/build-golf-holes.mjs` ze 13 predloh a kazdou sam dohral; test prehrava reseni vsech jamek. Vyber po osmnactkach se souctem hvezd, tlacitko na dalsi jamku, dva nove svety (podzim, cukrovy).
- Novy vzhled her (barevny a hravy): **Minigolf** ma tri svety po 6 jamkach, novou kresbu prekazek, hul a ukazatel sily pri mireni, stopu za mickem a konfety; fyzika, jamky a skore beze zmeny (`games/mini-golf/Course.tsx`). **Sachy, Dama, Sipky, Kulecnik** maji vlastni barvu, obrazek na uvodni obrazovce a plasticke figury, desky a koule (`constants/GameLooks.ts`, `components/GameHero.tsx`).

## 2026-12-27

- 4 nove klasicke hry (50 → 54): **Sachy**, **Dama** (ceska pravidla), **Sipky** (301), **Kulecnik** (9 kouli). Vsechny proti pocitaci (3 obtiznosti) i ve dvou na jednom telefonu, kulecnik i bez soupere. Spolecny zaklad `components/versus/` a `utils/boardSearch.ts`.
- **Webova verze (iPhone):** nova verze uz neceka na uplne zavreni aplikace, nabidne se zpravou a pri dalsim otevreni se ukaze vzdy; Nastaveni ukazuje cas sestaveni. Tahani prstem ve hrach uz Safari neprerusi (`constants/dragSurface.ts`).
- Nove testy publikovane webove verze (offline, aktualizace, dotykove hry) v Chromiu a WebKitu (`e2e/web-app/`).

## 2026-12-26

- 3 nove hry (47 → 50): **Minigolf** (`mini-golf`, 18 jamek, kazda ma v testu overene reseni na par), **Hadej cislo** (`number-guess`, 4/5/6 cislic, sipka vyssi/nizsi), **Najdi na mape** (`map-pin`, 96 mist ve 12 jazycich, mapa z Natural Earth pribalena v aplikaci, svet / Evropa, hranice lze vypnout).
- **Denni hra stejna pro vsechny**: hra i uroven se pocitaji z kalendarniho data (`utils/daily.ts`), takze bez internetu maji vsichni totez; strida se 7 her, pocita se prvni dohrana hra dne (`store/useDailyStore.ts`), vysledek jde sdilet z Home. Nahrazuje puvodni denni vyzvu, kde byla spolecna jen hra, ne uroven. Test hlida 10 let bez opakovani (minigolf, cislo, mapa, sudoku).

## 2026-12-25

- Sky Pixels (`nonogram`): tuknuti uz neprozrazuje reseni. Policko zustane tak, jak ho hrac vyplnil (druhe tuknuti ho vymaze); cisla radku/sloupce zcervenaji a chyba se pocita, az kdyz uz vyplnena policka nemohou cislum odpovidat (`isLineBroken`). Vyhra = presny obrazek. Napoveda opravi i spatne vyplnene policko. Webova verze v `docs/app` prestavena.

## 2026-12-23

- **novy uvod** (4 kroky misto 6: vitej + jazyk, co funguje offline, co te bavi, domaci mena; prubeh nahore) a **jednotny vyber** `components/SelectField.tsx` (pole s aktualni volbou + cely seznam, hledani bez diakritiky) pro menu, jazyk, jazyk frazniku a destinaci letu misto posuvnych rad; nazvy men v jazyce aplikace jen na webu (`Intl.DisplayNames`, Hermes ho nema → anglicky)
- Hadej slovo: spravne pismeno na spravnem miste je zelene (`success`), jak rikaji pravidla; drive barva motivu (`tint`).
- Pristani na draze: cilova zona je zelena; web: motiv z Nastaveni i systemovy tmavy rezim funguji (`useColorScheme.web.ts` odstranen).
- **webova aplikace pro iPhone** (bez App Store): `node scripts/build-web-app.mjs` vytvori `docs/app/` (GitHub Pages, `/flightMode/app/`), service worker ulozi celou aplikaci (~20 MB) pro offline; na webu nove hraji zvuky v Relaxu. Overeno v Chromiu s vypnutym serverem (vsechny obrazovky a 47 her, zvuk), neovereno na skutecnem iPhonu. Build se neaktualizuje automaticky.

## 2026-12-22

- Kontrola UI vsech obrazovek a her (360x640, 390x844, 820x1180, 1280x800; svetly/tmavy/crazy; de/cs/pl/en): akcentni barva `tint` ve svetlem (#1d72b0) a crazy (#ff5cc0, `onTint` tmavy) motivu splnuje AA i jako text (hlida `themeContrast.test.ts`); tlacitka uz nepretekaji mimo obraz (TurnBanner, Nonogram); Sky Defense spousti vlnu tlacitkem v hornim radku; obrazovky ve stacku maji na tabletu sloupec 640 dp (`useTabletLayout`).

- **audit cele aplikace** (paralelni auditori nad vsemi 47 hrami, detskym rezimem, obrazovkami a stahovanim; kazdy nalez overen v kodu, testem nebo v prohlizeci pred opravou). Opraveno: Maze Muncher (duchove se po snezeni uz neozivili; tecky ve svetlem motivu), Flight Path (letadla mizela za hornim/dolnim okrajem), Word Scramble (jeden timeout ukoncil vsechna kola), Sun & Moon (chyba se pocitala pri pruchodu pres slunce), Sky Pixels (napoveda po spatnem krizku vedla k falesne vyhre), Split Duel (soucasne doteky obou hracu — vlastni zpracovani dotyku misto Pressable), Hangman (nerovny pocet tahu, opakovana slova), Emoji Story pro 2, Runway Jam napoveda, Mahjong zamichani bez efektu, Word Guess (stejne slovo po prohre), Cargo Blocks (skore pri restartu), vysledkova obrazovka („Posledni" = predchozi hra; `previousLast` v `GameProgressUpdate`), rozmery her na 360x640 a tabletu na sirku (Sky Defense se skaluje, simulace zustava ve 40 jednotkach), editor letu, Nastaveni
- **stahovani pred letem**: `app/preflight.tsx` ma sekci „Volitelna stahovani" (clanky, kviz, kurzy, obrazky) s pravdivym stavem a jednim tlacitkem; `syncContent/syncQuizPacks/syncRates({ force })` preskakuji jen cooldown a backoff, nikdy sync policy; `syncArticleImages()` v `utils/imageSync.ts` (stahovani do `.part` + validace); neuspesna aktualizace kvizu nemaze funkcni balicky; opakovani pri navratu aplikace do popredi (`useForegroundRetry`)
- neovereno na fyzickem zarizeni (Split Duel ve dvou, skalovani Sky Defense, presun souboru obrazku, TalkBack)

## 2026-12-21

- upgrade na **Expo SDK 58** (nativni build **1.9.0**): RN 0.88.2, React 19.3, reanimated 4.7.1, worklets 0.13.3; bez zmen funkci; upravy typu (ref na ScrollView/View, `StyleProp`, barva ikon v tab baru); `npm audit` 0 high; `overrides` pro expo-router odebrano; `react-test-renderer` jako prima dev zavislost. Overeno: tsc, Biome, Jest, Playwright E2E na webovem exportu, `expo prebuild` pro Android. Neovereno: release build na zarizeni

## 2026-12-20

- nativni build **1.8.2**: prvni seskupeny Dependabot update knihoven (expo-updates 57.0.29, expo-notifications 57.0.26, expo-splash-screen, expo-build-properties, expo-insights, zustand 5.1.0, posthog-react-native 4.90.1) — v 1.8.1 tyto verze oproti puvodnimu zapisu nebyly; GitHub Actions na aktualnich hlavnich verzich; Dependabot zprisnen (bez majoru, bez balicku pripnutych Expo SDK, bez lint toolchainu)

## 2026-12-19

- bezpecnost + udrzba (nativni build **1.8.1**): patch updaty Expo SDK 57, zustand 5.1.0, posthog 4.90.1, `npm audit fix` (critical 1 → 0, high 6 → 3; zbyva `decode-uri-component` v expo-router — oprava az se SDK 58); feed: `sources[].url` jen https; CI s read-only tokenem, actions tretich stran pripnute na SHA. Tri nezavisle security review (app, nativni modul + konfigurace, CI + Worker + web): zadny high nalez; opraveno: release jen z `main`, `EXPO_TOKEN` jen v publish kroku, `eas-cli` pripnute, validace feedu (typy vsech jazyku, limity, feed nemuze zamknout free clanek za Plus), blokovana nepotrebna Android opravneni, zasady soukromi doplneny (Expo updates, kvizove balicky, API.Market, odkaz na Google); Dependabot (`.github/dependabot.yml`); kvizove balicky se overuji proti SHA-256 z indexu (`utils/sha256.ts`); release lane rozhoduje `scripts/release-lane.mjs` proti poslednimu USPESNEMU releasu (nativni zmena vypadla z fronty → stejne build); Worker: nejiste „nenalezeno" jen 60 s, IPv6 po /64, denni limit na klienta
- karta letu na Home: tlacitko „Stav letu na Googlu" (jen pri platnem cisle letu) otevre `https://www.google.com/search?q=<cislo>` v prohlizeci — Google tam ukaze svou kartu se stavem letu (gate, zpozdeni, prilet). Google nema verejne letove API, aplikace nic nestahuje ani neparsuje. Analytika `flight_status_opened { phase }` bez cisla letu. 2 nove klice × 12 jazyku

## 2026-11-07

- FlightMode Plus expertni level packy pro 3 logicke hry (jen NOVE levely za stavajicimi; vsechny drivejsi levely zustavaji zdarma): **Ucpana ranvej** +12 (levely 19–30, 28–46 optimalnich tahu, kazdy tezsi nez nejtezsi free level 18 s 27 tahy; BFS overuje resitelnost + presny optimalni pocet tahu, hvezdy podle stejneho pravidla 3★ = optimum / 2★ = ceil(1,5×)), **Nebeske pixely** +10 (levely 16–25, 10×10 → 12×12, cestovatelske motivy: kotva, pas, slunecnik, kufr na koleckach, globus, ridici vez, spendlik na mape, Eiffelovka, kompas, vlak; line-solver dokazuje resitelnost cistou logikou ⇒ unikatni reseni; 12×12 je maximum, ktere na 360dp telefonu jeste necha klepatelna policka), **Slunce a mesic** +10 (levely 17–26, 10×10, 74–83 prazdnych poli, presne jedno reseni overene `countSolutions`)
- gating: `utils/plusLevels.ts` (cista funkce `canPlayLevel` / `levelTapAction`, testy v `__tests__/plusLevels.test.ts`) + `hooks/usePlusLevelGate.ts`; v level pickeru sekce „Expertni balicek Plus", odznak Plus (`components/PlusLevelBadge.tsx`), bez Plus zamek misto hvezd a klepnuti otevre `/plus` misto spusteni (i tlacitko „Dalsi level" za poslednim free levelem); s Plus se hraje normalne vc. `levelStars`
- obrazovka Plus: novy perk „Expertni balicky levelu"; 4 nove klice × 12 jazyku (`plusLevelBadge`, `plusExpertPack`, `plusLevelA11y`, `plusPerkLevels`)
- Runway Jam: hvezdickove pravidlo presunuto do `games/runway-jam/logic.ts` (`starThresholds`, `getStars`, `getFinalStars`) kvuli testum, chovani beze zmeny
- FlightMode Plus posilen: 4 dechove vzorce v Relax (box breathing zustava zdarma a vychozi), 6 dlouhych Plus pruvodcu (spanek na dlouhem letu, jet lag, turbulence, dlouhe prestupy, deti, pohodli) v en/cs/de se zdroji; Explore Plus badge, bez Plus nahled + upsell karta; `ContentItem.plus` / `sources` validovane ve feedu (feed je free, pokud `plus: true` nenastavi); Plus obrazovka prepsana (co Plus obsahuje, jednorazovy nakup, zadne reklamy, free zustava free) ve 12 jazycich

## 2026-11-02

- verze 1.8.0: dětský režim (12 her), světový kvíz ve 12 jazycích, opravy sudoku a převodníku, bezpečné ukládání; nativní build + Play draft
- code review: odstranen Claude review workflow i @claude bot (zadny Claude token); review dela GitHub Copilot (`.github/copilot-instructions.md` prepsan, checklist na zacatku) + `static-analysis.yml` (CodeQL + Dependency Review); `release-main` ignoruje `.github/**`
- svetovy kviz: serverove balicky ve vsech 12 jazycich (preklad + nezavisla recenze kazdeho jazyka, `<lang>_drop` pro otazky prozrazujici odpoved nebo citlive v danem jazyce); fun pass nahradil 110 nejslabsich otazek

## 2026-11-01

- Detsky rezim — 6 novych ciste detskych her (celkem 12, mimo dospely registr): Barvy / omalovanky (`games/colouring`, 4 obrazky z jednoduchych tvaru bez SVG, 6 pastelek, ✓ = oslava), Stiny (`games/shadows`, silueta = emoji pres `filter: brightness(0)`, 5 kol), Pocitani (`games/counting`, 1–5 predmetu, tlacitka s teckami jako na kostce, 5 kol), Tvary (`games/shapes`, tazeni do obrysu, prichyceni, spatny obrys = zavrteni a navrat), Tecky (`games/dot-to-dot`, 1→5 pak 1→7, cara a odhaleni obrazku) a Bludiste (`games/maze`, seedovane DFS bludiste 4×4 → 5×5 → 6×6 v `utils/kidsMaze.ts`, tah prstem nebo klepnuti na sousedni pole, napoveda po 6 s). Logika v `utils/kidsGames.ts` + `utils/kidsMaze.ts`, testy `__tests__/kidsNewGames.test.ts`, smoke + e2e rozsireny; detsky home 12 dlazdic od nejjednodussi, barvy dlazdic se cykli pres `kidsTile1–6`; 22 novych klicu ve 12 jazycich.
- opravy z testovani: sudoku hlasi plnou plochu se spatnymi cisly; prevodnik prohodi meny pri vyberu meny z druhe rady, cipy reaguji pri otevrene klavesnici
- world quiz: Quiz ma start obrazovku s volbou Mix (vychozi, 10 svetovych + 5 leteckych) / Svet / Letectvi; 100 pribalenych svetovych otazek ve 12 jazycich (`data/worldQuiz/<lang>.json`, generuje `scripts/build-quiz-data.mjs` z pipeline slozky), po odpovedi "Vedeli jste?" vysvetleni + tlacitko Dalsi (letecke otazky dal auto-posun 750 ms); bez opakovani per jazyk (`store/useQuizStore.ts`, historie max 2000 id, novy cyklus po vycerpani), Fisher–Yates michani otazek i moznosti s premapovanim spravne odpovedi; vzdalene packy pro en/cs/de (`content/quiz/<lang>/index.json` + `pack-NNN.json` po ≤ 250, 1000 / 1000 / 996 otazek navic, sha256 per pack) — `utils/quizSync.ts` + `store/useQuizPackStore.ts` (fileStorage, Online Sync, hydratace, 24 h cooldown, ETag/304, 404 = nepublikovano, validace + zahozeni vadnych otazek) + `components/QuizSyncBootstrap.tsx`; event `quiz_pack_sync_result { result, packs }`; `updateProgress("quiz", skore)` beze zmeny
- Detsky rezim (3–6 let, zapina rodic v Nastaveni → Detsky rezim): `kidsMode` v `store/useSettingsStore.ts` (persist, stare ulozene nastaveni → `false`), `hooks/useKidsMode.ts`; zamek rout v `app/_layout.tsx` pres cistou funkci `decideRootRedirect` (`utils/kidsMode.ts`) drzi vse v `app/kids/*` (deep linky, notifikace, Android zpet na detskem home = aplikace do pozadi); detsky home `app/kids/index.tsx` (velke obrazkove dlazdice 2/3 sloupce, rodicovsky zamek = drzet 3 s s krouzkem a haptikou, `components/kids/KidsParentLock.tsx`), host her `app/kids/[id].tsx`, registr `data/kidsGames.ts`; 6 detskych variant `games/<id>/kids.tsx` (memory, odd-one-out, simon-says, whack-mole, sliding-puzzle, cargo-catch; logika `utils/kidsGames.ts`) bez pravidel, odpoctu, skore, casu a prohry, konec `KidsCelebration` (▶ / 🏠); dospele hry beze zmeny. Centralni pojistky: `captureAnalyticsEvent` je no-op (nic se nefrontuje), upload mode `hold`, `updateProgress` / `checkAndUnlock` / `updateStreak` nic nezapisi, zadny review prompt, Play Games auto sign-in, achievement toast ani OTA dialog; hudba se zastavi. Barevne tokeny `kidsBackground` / `kidsTile1–6` / `kidsOnTile` ve vsech 5 paletach (kontrast testovan). Privacy policy (md + web en/cs) doplnena, "Last updated" 1. 11. 2026. Testy: `__tests__/kidsMode.test.ts`, `__tests__/kidsGamesSmoke.test.ts`.

## 2026-10-31

- volitelne vyhledani letu podle cisla ("Doplnit" v editaci letu): Cloudflare Worker `services/flight-lookup` (proxy na AeroDataBox pres API.Market, KV cache `v1:{CISLO}:{DATUM}`, rate limit binding per klient, denni strop volani pres Durable Object, zadne logy) + klient `utils/flightLookup.ts` / `hooks/useFlightLookup.ts`; vyplni odlet (UTC → mistni cas zarizeni), delku a cil podle letiste (`data/destinationAirports.ts`, 44 destinaci); respektuje Online Sync; event `flight_lookup_result` bez cisla/data; v produkci VYPNUTO (bez `EXPO_PUBLIC_FLIGHT_LOOKUP_URL`) do prechodu na placeny plan; privacy policy 3.7; deploy workflow `deploy-flight-lookup.yml`, `release-main` ignoruje `services/**`

## 2026-10-28

- promo web v `docs/` (GitHub Pages, en + cs, bez trackeru) + publikovana privacy policy; odkazy v Settings; `release-main` ignoruje `docs/**`

## 2026-10-27

- backlog: theme tokeny ve hrach (kontrast test), pauza Color Clash + Odd One Out, Word Guess hitSlop, responzivni mrizka uspechu v profilu, Play Games sign-in az po onboardingu, jest ignoruje `.claude/`
- lokalizovane nazvy destinaci: `data/destinationNames.ts` (44 destinaci × 12 jazyku, mesto + zeme, zavedena exonyma Tokio/Paříž/Wien…), `getDestinationCity()` / `getDestinationCountry()` v `data/destinations.ts`; pouzito na Home (FlightCard, LandedCard, DestinationCard), v Destinations, checklistu, editaci letu (vc. jet-lag notifikace) a Passportu; retezce s {{city}} prepsane do 1. padu v cs/pl (a fr/it/pt kvuli clenum Le Caire / Il Cairo); popisy achievementu pouzivaji nazvy her daneho jazyka (12 jazyku); systematicka cs korektura celeho `content/feed.json` (365 pruvodcu, 83 oprav, verze 2026-10-27.1)

- review kolo 8: persistStorage identicky prepis se porovnava jen s potvrzenym stavem disku, duplikat slozeny do rozepsaneho zapisu drzi pokus v rezervě a po selhani se zopakuje; box-breaker multi-ball cap 9 celkem; passport ne-konecna delka = 0 min; cross-code-breaker `calcBullsCows` v logic.ts + property test; cs plurály pres `tn()` (`useTranslation`) + `pluralForms` — MatchResult `scoreLabel` muze byt funkce skore (mpWinsLabel/mpPoints/esVotes/cbzAnswers/snReads/solA11yStock/cbA11yPieceSize *One/Few/Many/Other ve 12 jazycich, tbPoints → mpPoints), sliding-puzzle "Tahy: N"; genderove neutralni cs ("Připraveno k letu", esFrame5, category-blitz pravidla); clanky: fastest-routes vychod/zapad, carry-on-liquids roll-on misto tuheho deodorantu, Lisabon bacalhau susena solena treska, Kahira GEM oficialne otevreno 11/2025 (en/cs/de)
- review kolo 7: duel-dice migrace v4 zachova skore > 160 (stary format max 10*10+60, nizsi nejednoznacne → reset); color-clash hlavicka ukazuje skutecny prubezny soucet (i pod 0, ulozeny vysledek min. 0 — floor po kazdem kole by dal body za necinnost); flight-path scoreRef/landedRef synchronne v ticku (pristani v ticku srazky se zapocita), spawn pres timeout chain bez extra spawnu pri pristani; whack-mole pauza/resume i tick kontroluji phaseRef (zadne dvojite updateProgress); billing de-dupe tipu i na hydratovane ceste
- review kolo 6: flight-path letadla se nespawnovala (updater cteny hned po setState + game loop prepisoval planes ze stareho refu); FlightCard zbyvajici cas zamrzal (compiler memoizace `Date.now()` → `nowMs` parametr); word-guess mrtva deska po Resetu (timery v refech); `useHaptic` stabilni objekt (GameResult/MatchResult/GameCountdown/intervaly), GameCountdown `onComplete` pres effect event; persist recovery preskoci re-read kdyz se behem blokace menil stav (zadne tiche vraceni), billing spotrebuje tip i kdyz store nehydratuje (bez lokalniho pocitadla), de-dupe dle tokenu/id/data; useAutoPause jen jednou + idempotentni pauza (sudoku, sliding-puzzle, cabin-call); useGameStore migrace v4 (reset duel-dice skore); color-clash skore min. 0; code-breaker pocet kol = nasobek hracu; quiz/sky-math posun neceka za pauzou; article_open jednou; whack-mole dvojity spawn
- review kolo 5: tri multiplayer hry nesly dohrat (cleanup efekt rusil timery: duel-dice, duel-emoji-find, split-duel + stale state ve split-duel); runway-landing opakovane skorovani, sky-defense dvojita odmena, duel-dice poradi dle vyher, Fisher–Yates shuffle (quiz/sky-math/cabin-call/memory), cargo-catch won, color-clash bodovani; persist recovery (retry + background rehydrate), tipy cekaji na hydrataci, auto-pauza iOS; 1447 testu
- review kolo 4: bezpecne ukladani (guarded storage pro vsechny store — zadny zapis pred hydrataci, `.corrupt` zaloha, atomicke zapisy souboru; sync clanku/kurzu ceka na hydrataci + settings), iOS cache obrazku relativne; let lze editovat, po 48 h zpet na "pridat let", dvojklik guard, checklist pred letem; auto-pauza casovanych her, A11yOverlayScope ve hrach, ctecka v Solitaire/Mahjong/Sky Match/Cargo Blocks, maxFontSizeMultiplier; plural helper (Intl.PluralRules); 1419 testu
- review kolo 3: regrese z oprav (offline analytika trvale ve fronte s casem udalosti, prevodnik dle jazyka 1,250 = 1,25 v cs, legacy postup Good Host, feed timeout hlavicky/telo + ETag 304, hydration timeout, sleep timer pri stopSound, odolny RootErrorBoundary); casove zony (streak pres datovou hranici, jet-lag wrap ±12 h, spaci okno jen behem letu, ulozeny homeOffsetMinutes letu, DST denni vyzva, passport NaN); pristupnost (labely, selected stav, 44 dp, oznamovani overlayu); lazy nacitani prekladu; druhy mutacni audit 65,6 % → 93,75 %, 1342 testu
- review kolo 1+2: sudoku/ATC updater chyby, sleep timer pri zhasnutem displeji, Play Games retry + resend, hydration zavody; sudoku banka jednoznacna, host achievementy jen z realnych zapasu, snake otoceni, prevodnik s oddelovaci tisicu; soukromi (opt-out pred hydrataci, buckety misto presneho casu letu, sanitizace chyb, timeout feedu, obrazky dle sync politiky); preklady (popisy achievementu, 45 anglickych pravidel, de/fr/pt sjednoceni, cs/de gramatika); mutacni audit testu 56 % → 95 %, 1200+ testu

## 2026-10-25

- sibenice cestina: seznam byl ořezany na A–Z (BEH, PRISTANI) a obsahoval nesmysly (PLN, OSOV, TYRL); novy seznam 78 skutecnych slov s diakritikou, klavesnice A–Z odkryva i pismena s hackem/carkou (R → Ř); testy hlidaji resitelnost vsech jazyku; z Wordle odstraneno VEPŘO a SUSHI
- prevodnik men offline: drive offline jen 33 kuratorovanych men, ostatni (z rozsireneho seznamu nebo podle regionu telefonu) ukazovaly "–" dokud se nestahly zive kurzy; nove pribaleny snimek 165 men (`data/currencyRatesSnapshot.ts`, kurzy 2026-10-25) — kazda nabizena mena prevadi i bez site, zive kurzy maji prednost; test hlida pokryti

## 2026-10-17

- nove hry Rozbij krabice (breakout: 12 urovni, odolne krabice, bomby, tajemne krabice, kovove chodby, fals palky, ohniva koule; prst nebo naklon) a Zrout v bludisti (styl Pac-Man: 4 duchove, velke tecky, tunel; tah prstem nebo naklon); katalog 45 → 47; verze 1.7.0
- lokalni kontroly shodne s CI: `.gitattributes` (LF), skripty `lint` a `typecheck`; 4 slabe testy zpresneny
- 9 novych uspechu pro Palubni trojky, Nakladani kufru, Pasians a Mahjong (48 → 57), napojene na Play Games (hromadny import CSV + ikony v `assets/play-store/achievements-v1.6/`)

## 2026-10-12

- hodnoceni aplikace: vlastni dialog (Ohodnotit / Pozdeji / Ne, diky) na Domu, jen online, po 4+ spustenich a 8+ hrach, nikdy behem hry; Pozdeji = znovu za 30 dni; nativni Play sheet z vysledku hry odstranen

## 2026-10-10

- nove hry: Palubni trojky (match-3, 30 urovni s hvezdami, specialni kameny, kaskady), Nakladani kufru (1010!-styl), Pasians (Klondike, draw 1/3, undo, auto-dokonceni); katalog 41 → 44; pak Mahjong (3 rozlozeni, vzdy resitelne rozdani) → 45; radek Nove k vyzkouseni ukazuje nejnovejsi hry
- Hledani slov: rezim velka osmismerka 10×10 s tajenkou (cs/de/en) a vyber slova tazenim prstu
- nova ikona: prepinac rezimu letadlo (navrh C), adaptivni + monochromaticka vrstva; splash drive ukazoval sablonovou mrizku Expo, ted ikonu na pozadi tematu; feature graphic pro Play (en/cs); verze 1.6.1
- Obrana nebe: kazda vlna zacina fazi stavby (postav veze, pak "Spustit vlnu N"); drive prvni vlna startovala hned a mezi vlnami karta zakryvala desku s 5s automatickym startem
- kviz: spatne odpovedi prepsane ve 12 jazycich, aby spravna nebyla nejdelsi (drive 34/50 otazek)
- Hadej slovo cesky (379 slov, klavesnice s diakritikou) a nemecky (416 slov, ÄÖÜ), ostatni jazyky anglicky 486 slov; klavesnice uz nepretika okraje; verze 1.5.2
- QA vsech 41 her na zarizeni (release build): Simon bez tlacitek (opraveno), swipe ve 2048 a Hadovi, odpocet v Pokynech posadky, mirnejsi start ATC (L1-2 +3 s paliva), Razeni sloupcu vetsi dlazdice, Hledani min citelne odkryta pole, Letove trasy bez prekryvajicich se popisku, Hledani slov + Presmycky cs/de slova
- Relax: zvuky hned pod nadpisem, vychozi hlasitost odpovida volbe; Profil: mrizky pres celou sirku
- cestina: tykani jednomu hraci vsude, rodove neutralni formulace, ceske nazvy her, mesta v 1. pade; kviz ETA uz neprozrazuje odpoved

## 2026-10-09

- velke obrazovky: zrusen zamek orientace v manifestu (Play hlaseni), telefony drzi portrait runtime zamkem (`OrientationPolicy`, nejkratsi strana < 600 dp), tablety/skladacky/desktop se otaci; vsechny hry v centrovanem portrait sloupci (`useGameDimensions`), Memory se vejde i na vysku; tilt-balance mapuje osy podle natoceni displeje; overeno web sweepem 13 obrazovek + 41 her (start i hra) na 1280x800, 800x1280 a 390x844
- release build: R8 minifikace + obfuskace + shrink resources (Play: DEX optimalizace, obfuskace 1 %); verze 1.5.1
- opravy: presmerovani na onboarding pred nactenim nastaveni (vracejici se uzivatel), webovy build padal na `baseScheme` (sdilene helpery v `components/colorSchemes.ts`)

## 2026-10-06

- zavedeny striktni lint: Ultracite (Biome preset, core+react+jest) — `npm run check` / `npm run fix`, `biome ci` v CI (errors blokuji, warnings ne); cela codebase dovedena na 0 lint erroru (~4900 nalezu: autofixy + rucni refaktory — vnorene ternary, shadowing, leaked JSX render, hoisted regexy, explicitni inkrementy); zamerne odchylky dokumentovane primo v `biome.jsonc`; predchozi dluh (hook deps, index keys, komplexita) tracked jako warningy

## 2026-10-05

- FlightMode Plus (jednorazovy nakup) + spropitne pres Google Play Billing (`expo-iap`), obrazovka `app/plus.tsx` nahrazuje externi odkaz Buy Me a Coffee; Plus odemyka temata Midnight/Sunset a odznak v profilu, nic z free verze se nezamyka
- vyzva k hodnoceni v Google Play po novem rekordu (3+ otevreni, max 1x za 60 dni)

- sudoku: kazda hra je nahodna symetricka varianta jednoho z 15 overenych puzzlu (nekonecno variant, stejna obtiznost)

- Letovy pas v profilu: razitko za kazdy odletany let + soucty (lety, hodiny ve vzduchu, mesta, zeme) a sdileni textoveho souhrnu s odkazem na Play Store; historie letu v `useFlightStore.log`

- clanky se synchronizuji z `content/feed.json` (raw.githubusercontent.com, nula nakladu); Sanity klient (nikdy nenakonfigurovany) odstranen
- online feed: 365 pruvodcu mesty (en/cs/de) — vsech 44 destinaci + hlavni mesta a druha mesta Evropy, Afriky, Ameriky a Karibiku, Asie a Oceanie; tlacitko "Pruvodce" na karte destinace
- cache synchronizovanych clanku je v souboru (`utils/fileStorage.ts`), ne v AsyncStorage (Android limit ~2 MB na hodnotu)
- `release-main.yml` ignoruje `content/**`, publikace clanku nespousti release

## 2026-09-14

- Post-landing rezim na Home: 48 h po priletu vede karta „Pristal jsi v {city}" (lokalni cas, fraznik/prevodnik/tipy jednim tapem), pak checklist a cestovni nastroje, hry az dole (`utils/flightPhase.ts`, `hooks/useFlightPhase.ts`)
- Jetlag notifikace 10 minut pred doporucenym oknem spanku (planovana pri ulozeni letu, rusena pri smazani letu)
- Checklist polozky per destinace: 33 mest ma blok „Pro {city}" (IC karta, hotovost, ESTA/eTA, oblekani, voda z kohoutku, repelent, opalovaci krem, vrstvy, destnik, dopravni karta, drobne na spropitne, adapter); pocitaji se do progressu i achievementu
- Nova hra **Zkouska turbulenci** (`tilt-balance`, katalog 40 → 41): prvni hra na akcelerometr — drz telefon naplocho a udrz kulicku ve zmensujicim se kruhu proti poryvum; solo i pass-and-play 1–6; pridan `expo-sensors` (+ iOS motion permission pres config plugin), bez senzoru se zobrazi vysvetlujici obrazovka; achievement Pevna ruka
- Nova hra **Kategorie na cas** (`category-blitz`, katalog 39 → 40): 20 s na vyjmenovani co nejvic veci z kategorie, ostatni rozhoduji; 40 kategorii jako i18n klice (funguje ve vsech 12 jazycich); achievement Bystra hlava
- Domaci mena v onboardingu a nastaveni; prevodnik z ni vychazi; sdilena komponenta `CurrencyPicker` (chipy + vyhledavani)
- Home refactor: 1000 radku rozdeleno do `components/home/*`, `index.tsx` je orchestrator (~315 radku), bez zmeny UX
- Seat Neighbor otazky ve vsech 12 jazycich; 14 clanku (Travel Tips + Health) prelozeno do es/fr/it/pl/pt (celkem 8 jazyku)
- Suite 652 testu / 25 suites

## 2026-09-13

- Expo SDK 57 (RN 0.86.3, reanimated 4.5.1), verze appky 1.4.0, React Compiler pres `app.json`; cisty lockfile, `expo-doctor` 21/21
- Cestovni nastroje offline: **checklist** (5 sekci / 27 polozek + vlastni, reset per let, `useChecklistStore`), **cas v destinaci + jet lag** (destinace maji `timezone`/`utcOffsetMinutes`, `utils/timezone.ts`, karta na Home s doporucenim spanku), **fraznik** (24 jazyku × 12 frazi, romanizace), **prevodnik** (33 men, bundlovane priblizne kurzy + automaticka aktualizace z open.er-api.com pri pripojeni, 12 h cooldown, rucni refresh, po syncu vsech ~166 men pres vyhledavaci picker; °C/°F, km/mi, kg/lb); 5 novych traveler achievementu; vstupy z Home ("Travel tools"), Preflight a karet destinaci
- Fallback clanku na EN s badge pro 9 jazyku bez lokalizovaneho obsahu; lokalizovane labely tipu destinaci; prelozeny not-found a notifikace; streak podle lokalniho dne (ne UTC)
- Multiplayer sjednoceni: `components/multiplayer/` (PlayerSetup se jmeny hracu, TurnBanner, PlayerScoreStrip, PassDeviceOverlay, MatchResult), `usePlayersStore`, `PlayerColors`, scoring konvence `recordMatch` (host = sedadlo 0); vsech 8 MP her migrovano (tokeny, i18n uniky, a11y, draw haptika, rematch se stejnym nastavenim); smazano 71 mrtvych klicu
- 3 nove MP hry: **Split Duel** (sharedScreen, simultanni, horni pulka otocena o 180°), **Soused ze sedacky** (icebreaker pro 2, Sync skore, 60 otazek en/cs/de), **Turbulentni pribehy** (emoji story chain 2–6 hracu, hlasovani); 7 achievementu; katalog 36 → 39; suite 625 testu / 22 suites

## 2026-07-25

- Logic games update: hint system ve vsech 3 logickych hrach (kazdy hint poheneny vlastnim solverem hry: Runway Jam = dalsi optimalni tah z BFS, Sky Pixels = jedna logicky vynucena bunka, Sun & Moon = jedna bunka reseni; pouziti hintu = strop 2 hvezdy), nove levely (runway-jam 12→18 expert tier, nonogram 10→15 obrazku 10×10, sun-moon 12→16 tezsich 8×8) — vse solver-verifikovane testy; lokalizovane a11y popisky (7 novych klicu × 12 jazyku)
- 3 nove logicke hry na rozvoj logickeho mysleni, kazdy level overeny solverem v unit testech (katalog 33 → 36 her): **Ucpana ranvej** (`runway-jam`, Rush Hour klon, 12 levelu, BFS solver overuje resitelnost + presny optimalni pocet tahu), **Nebeske pixely** (`nonogram`, picross, 10 puzzlu 5×5→10×10, line-solver dokazuje resitelnost cistou logikou bez hadani ⇒ unikatni reseni), **Slunce a mesic** (`sun-moon`, Takuzu/Binairo, 12 levelu 4×4→8×8, backtracking solver overuje presne jedno reseni). Vsechny: level-select s hvezdami (`levelStars`), 3 nove achievementy (Pozemni dispecer, Pixelovy umelec, Rovnovaha) vc. PGS mapy, preklady ve 12 jazycich.
- Nativni bridge pro push achievementu do Play Games: lokalni Android-only Expo modul (`modules/play-games/`, Kotlin nad Play Games v2) — sign-in, unlock/increment achievement, overlay. New-Arch-safe (bez neudrzovane komunitni lib), autolinkovany z `./modules` (overeno pres `expo-modules-autolinking`), napojeny pres `utils/playGames.ts`; JS strana no-op na iOS/web/Expo Go. Push achievementu jeste vyzaduje doplnit `CgkI…` Play ID do `data/playGamesAchievements.ts`. Kotlin/Gradle build overitelny az v nativnim buildu.
- Google Play Games SDK zalinkovan do Android buildu: `withPlayGames` config plugin pridava `app_id` string, manifest meta-data `com.google.android.gms.games.APP_ID` a gradle dependency `play-services-games-v2:21.0.0`; realne app id `944569415010` ve `app.json` `extra.playGamesAppId`. Tim je SDK v produkcnim AAB (splnuje Play Console pozadavek "add the Play Games SDK to your APK") a diky auto-init v2 se hrac automaticky prihlasi do Play Games pri startu bez dalsiho kodu. Pushovani achievement unlocku z JS jeste vyzaduje nativni bridge (tracked). Zmena app.json+plugins → dalsi release na main jde plnym nativnim buildem. Postup: `documents/play-games-setup.md`.
- Google Play Games Services (PGS) — kod-strana scaffolding (inertni, guarded, neovlivnuje soucasne chovani): `utils/playGames.ts` wrapper (dynamicky resolve nativniho modulu → no-op v Expo Go / iOS / web / soucasnem release buildu), `data/playGamesAchievements.ts` mapa `localAchievementId → Play ID` (30 achievementu, zatim null), fire-and-forget push po lokalnim unlocku v `useAchievementStore`, `PlayGamesBootstrap` (silent sign-in on launch), `plugins/withPlayGames.js` config plugin (no-op bez app id), CI test proti driftu mapy. Aktivace vyzaduje Play Console/Google Cloud setup + nativni modul v dev buildu — postup v `documents/play-games-setup.md`. Suite 281 testu / 14 suites.

## 2026-07-20

- code/UX review + opravy: odstraněn duplicitní `tap-rush` (podmnožina Whack-a-Mole) → 33 her; dark-theme kontrast (`onTint` token); Home zeštíhlená (pryč Quick Actions, Daily Challenge nahoru); a11y (GameControls + flight-close labely); haptika dýchání, useContentItems merge, minutový stepper carry, RECORD_AUDIO odebrán, EON→FlightMode, smazán tsc-errors.txt; doc drift v CLAUDE.md
- depth iterace: Minesweeper board logika vyextrahovana do `games/minesweeper/logic.ts` (mine placement s first-tap-safe + inject RNG, adjacency, flood reveal, win check) + unit testy pres seedy; destinace 39 → 44 (Doha, Varsava, Budapest, San Francisco, Auckland); suite 279 testu / 13 suites
- depth iterace: Snake pohybova logika vyextrahovana do `games/snake/logic.ts` (`step` pohyb/rust/kolize, `placeFood` s inject RNG, `opposite`, `getIntervalMs`) + unit testy; destinace 34 → 39 (Lima, Nairobi, Vancouver, Kodan, Kuala Lumpur); suite 252 testu / 12 suites
- depth iterace: Sudoku ciste helpery vyextrahovany do `games/sudoku/logic.ts` (souradnice, isPeer, computeErrors, isSolved, formatTime) + unit testy; test integrity obsahu (44 clanku: unikatni id, kladny readTime, neprazdne en/cs/de); destinace 29 → 34 (Madrid, Stockholm, Dilli, Osaka, Curych); suite 237 testu / 11 suites
- nova hra Word Search (`word-search`, novy zanr): najdi 6 skrytych leteckych slov v 8×8 mrizce (H/V/D, dopredu i pozpatku), vyber tapem prvni + posledni pismeno; achievement "Word Hunter"; cista grid logika v `games/word-search/logic.ts` + unit testy (citelnost umisteni pres seedy, detekce primky); +5 destinaci (29: Berlin, Kjoto, Rio, Ateny, Hanoj); suite 173 testu (celkem 34 her)
- depth iterace (bez nove hry — pokryti zanru je siroke): destinace rozsireny z 19 na 24 (Bali, Marrakech, Buenos Aires, Praha, Toronto); flight-recommendation logika vyextrahovana do `utils/flightRecommendations.ts` + testy; testy `useGameStore` (best/streak/levelStars/reset); AsyncStorage jest mock (`jest.setup.js`) — suite 156 testu
- nova hra Cargo Catch (`cargo-catch`): reflexni — posouvej vozik a chytej padajici naklad (+1), vyhybej se bombam (kazda = zivot); 3 zivoty, 60s wall-clock, ramp obtiznosti; achievement "Cargo Captain" (25); reflex/medium; 12 jazyku (celkem 33 her)
- testy: Word Guess cista logika vyextrahovana do `games/word-guess/logic.ts` + unit testy green/yellow/gray vcetne double-letter, integrita word poolu; opraveno neslovo "GROUN" → "PROPS"
- CI: GitHub Actions workflow (`.github/workflows/ci.yml`) — `tsc --noEmit` + `npm test` na kazdy push a PR
- destinace rozsireny z 14 na 19 (Soul, Kahira, Mexico City, Kapske Mesto, Viden)
- nova hra Sliding Puzzle (`sliding-puzzle`): klasicky 4×4 15-puzzle, garantovane resitelny shuffle, tahy + wall-clock casovac, pauza, countdown; achievement "Slide Master"; brain/medium/5 min; 12 jazyku (celkem 32 her)
- testy: zavedeny Jest (`jest-expo`) + `npm test` a 123 pure-logic/data testu v `__tests__/` — parita klicu vsech 12 jazyku, integrita registru her a achievementu, destinace, validita vsech 15 Sudoku puzzlu (puzzly vyextrahovany do `games/sudoku/puzzles.ts`)
- destinace rozsireny z 8 na 14 (Londyn, Singapur, Istanbul, Sydney, Lisabon, Reykjavik)
- flight ↔ destinace propojeni: flight setup ma nepovinny picker cile (8 destinaci); kdyz je nastaveny, karta na Home je "Tips for {city}" a odkazuje primo na tipy dane destinace (auto-expand pres `focus` param); Flight typ ma nove `destinationId`
- destinace & tipy na letiste (`app/destinations.tsx`, `data/destinations.ts`): prohlizeci obrazovka s praktickymi tipy (doprava z letiste, pohyb po meste, jidlo, penize, etiketa) pro 8 destinaci, dostupna z karty "Where you're headed" na Home; bundled offline obsah (EN), chrome lokalizovany do 12 jazyku
- Home "New to try" radek: hry, ktere uzivatel jeste neotevrel (max 4) — fresh obsah pro kazdy let (lepsi nez denni streak pro narazove pouziti); sledovano v novem `useDiscoveryStore`
- onboarding personalizace: novy krok "What do you enjoy?" pro vyber oblibenych kategorii her (skippable); ovlivnuje razeni doporuceni "Games for your flight"; ulozeno v settings
- per-flight reframe (app je narazova, ne denni): Home i Profil ukazuji "Flights" misto "Day Streak"; Profil ma "Games Tried" misto streak dlazdice; achievementy streak-3/streak-7 prepracovany z dennich streaku na navraty za dalsi lety — "Round Trip" (2. let, klicovy retention moment) a "Seasoned Flyer" (5 letu); `streakDays` zustava ve store, ale uz se nikde nezobrazuje ani nepouziva pro achievementy

- pre-flight readiness screen (`app/preflight.tsx`): modal z Home ("Ready to fly?"), potvrzuje offline dostupnost her/clanku/relaxu s zivymi pocty, ukazuje stav site a pri online nabizi "Download latest content"; 13 klicu × 12 jazyku
- Home: nova sekce "Games for your flight" — doporuci solo hry podle zbyvajiciho casu letu (kratky → rychle, dlouhy → hluboke/hard); bez backendu, z `estimatedTime`/`difficulty`
- Home: nova sekce "Jump back in" — naposledy hrane hry (nejnovejsi prvni, max 4) s nejlepsim skore pro rychle pokracovani; skryta pro nove uzivatele
- polish: lokalizovane a11y labely D-padu (2048, Snake) do 12 jazyku; nove sematicke tokeny `danger`/`dangerSurface`/`dangerBorder` ve vsech tematech, nasazene na wrong-answer plochy (quiz, sky-math, odd-one-out, reaction) a low-time casovace (tap-rush, whack-mole, cabin-call, emoji-find) — drive fixni tmave-cervene hexy spatne citelne na light tematu
- dependency alignment se stability opravami: react/react-dom 19.2.3, typescript 6.0.3, odebran nepouzity `expo-av`; pridana root error boundary + globalni JS error handler + izolace bootstrap komponent; eas.json ma internal-testing submit profil pro pre-launch report
- Sky Defense: oprava umistovani veze na spatnou bunku (souradnice odvozeny z absolutni pozice plochy misto element-relative locationX)

## 2026-07-05

- pridana nova hra Cabin Lights (`cabin-lights`): Lights Out puzzle — klepnutim prepinas svetlo + sousedy, cil zhasnout vse; 5 kol, deska roste 3×3 → 5×5, scramble generovany nahodnymi tapy (vzdy resitelne); skore 100/kolo + bonus za efektivitu tahu; brain/medium/5 min; prelozeno do vsech 12 jazyku
- game quality audit vsech 30 stavajicich her (logika, temata, UX) — opraveny nalezene chyby:
  - Whack-a-Mole: pauza nezastavovala herni cas (wall-clock deadliny se ted posouvaji o delku pauzy)
  - Air Traffic Control a 2048: dvojite volani `updateProgress()` pri soubehu dvou end-game podminek (pridan synchronni guard)
  - Cross Air Radar: hardcoded ceske "sestreleno" ve vsech jazycich → novy lokalizovany klic `arShipDown`
  - Connect 4 a Hangman: male dotykove plochy (18px / 34px) rozsireny pres `hitSlop` na ≥44px bez zmeny layoutu
- fix: `expo-notifications` se v Expo Go uz nenacita (SDK 53+ tam push odstranil) — lazy require + guard, dev/prod buildy beze zmeny
- zbyvajici nalezy auditu (hardcoded barvy mimo theme paletu v ~15 hrach, male klavesy ve word-guess) zapsany do todo-and-improvements.md

- pridany 3 nove hry: Word Guess (Wordle-style, denni vyzva), Sudoku (9×9, 15 hádanek easy/medium/hard), Snake (18×18, D-pad ovladani)
- pridano 5 novych achievementu: Word Solver, Word Master, Sudoku Novice, Sudoku Master, Snake Charmer
- UX: achievement badges na Profile zmenseny na 2 sloupce s popis — driv nescitelne male
- UX: hardcoded barvy (#f0f8ff, #ddd, #666, #999) na Home screen nahrazeny theme tokeny — opraveno v dark a crazy tematech
- UX: prazdny stav v Games je filtrace-aware — pri aktivnich filtrech ukazuje "Zadne hry" a tlacitko "Vycistit filtry"
- UX: day stepper v Flight Edit pouziva Ionicons sipky misto znakoveho textu; sipky se zakazuji na hranicich (dnes / +14 dni)
- UX: na Relax obrazovce je tenky progress bar pod odpocetem sleep timeru
- vsechny nove prekladove klice rozsireny do vsech 12 locale souboru

## 2026-06-17

- redesignovan flight setup formular: datum chips (Dnes / Zítra / +2 dny) + day stepper nahrazuji free-text datum input; hodina/minuta steppery nahrazuji free-text cas input; pridano volitelne pole pro flight number
- flight number se uklada do flight store a zobrazuje se na Home flight karte; neni zahrnuto v analytics payloadech
- zobrazen label lokalni timezone pod time stepperem
- pridana pauza do Quiz a Sky Math her (GamePauseOverlay + GameControls)
- pridan uvitaci card na Home pro noveho uzivatele (0 odehranych her) s CTA na Games tab
- zjednodusena GameRules emoji regex na `/^\p{Extended_Pictographic}/u`
- doplnen `achievement_unlocked` analytics event do `checkAndUnlock()` v `useAchievementStore`
- pridany 4 nove achievementy pro tezke hry: Sky Guardian (100+ v Sky Defense), Sky Commander (500+ v Sky Defense), Tower Operator (150+ v Air Traffic Control), Air Boss (500+ v Air Traffic Control)
- nove achievement preklady ve vsech 12 locale souborech

## 2026-05-08

- doplnen analytics opt-out toggle v Settings pod novou sekcí Privacy; preference je persistovana pres AsyncStorage a funguje pro vsech 12 jazyku; AnalyticsProvider reaktivne zapina/vypina PostHog sink bez nutnosti restartu appky

## 2026-05-06

## 2026-05-13

## 2026-05-15

- do Settings support sekce pridany nenasilny support CTA flow: titul "Bavi te FlightMode?", helper text "Podpor dalsi vyvoj", a akcni polozka "Stan se podporovatelem" (Buy Me a Coffee link)
- doplnen support funnel analytics tracking: `support_opened` pri otevreni Settings, `support_clicked` po kliknuti na support CTA, `support_completed` pri navratu do appky po odchodu na support odkaz

- doplnena retention instrumentation vrstva: `app_open` ted nese `app_open_count` a `is_returning_user`; pri druhem otevreni se posila `second_session_started`
- doplnen `first_session_completed` marker napric hlavnimi offline aktivitami (game finish, article finish, relax finish)
- doplnen `flight_setup_completed` event po ulozeni flight setupu/editace
- pridana local-notification foundation pres `expo-notifications`: Android channel bootstrap, notification handler a tracking `reminder_opened` po tapnuti na reminder
- flight setup se po ulozeni pokusi naplanovat local reminder za 3 hodiny; vysledek jde do analytics jako `reminder_scheduled` nebo `reminder_permission_denied`
- flight setup ted podporuje planovani odletu: uzivatel zadava datum + cas odletu a ulozeny `departureTime` je konkretni planovany timestamp misto automatickeho `now`
- local reminder scheduling je navazany na planovany odlet, ne na fixni offset od okamziku ulozeni

## 2026-05-06

- opraven Tap Rush timer: konec kola se ted ridi realnym elapsed time misto retezenych JS timeoutu, takze velmi rychle tapovani uz neprodluzuje odpoctovy cas
- upraven Tap Rush input: pocitani tapu se ted spousti uz na `PressIn` a haptika je omezena, aby se pri velmi rychlem klepani mene ztracely vstupy
- opraveny dalsi timed hry stejnym principem: Cabin Call, Emoji Find a Air Traffic Control ted odpocitaji podle wall-clock deadline (`Date.now`) misto zavislosti na presnem vykonani sekundovych JS ticku, takze rychle klepani neprodluzuje cas/fuel
- upraven layout hornich filtrovacich chipu v Games a Explore: radky maji stabilni vysku a explicitni mezery mezi chipy, takze se uz vizualne neprekryvaji
- upraven Sky Defense wave-clear stav: informace o dalsi vlne je ted ve stredovem overlayi misto pod herni plochou, takze obraz uz mezi vlnami neposkakuje
- doplneno potvrzeni restartu ve Sky Defense: top reset i restart z pause overlaye uz nejdriv oteviraji potvrzovaci dialog, aby nahodny tap nesmazal rozjetou hru
- opraven preview range ve Sky Defense: pri vybranem toweru se pri dotyku a tahu po boardu aktualizuje `placeCursor`, takze pri mireni pred polozenim vidis dosah obrany
- upraven Stack Sort progress: level select ted ukazuje drive ziskane hvezdy pro kazdy level a stary encoded vysledek se pri migraci prevede do nove `levelStars` historie
- opraven Reaction result modal: misto interniho score `1000 - ms` ted ukazuje realny nejrychlejsi reaction time v milisekundach; restart/reset taky cisti stare session `bestMs`
- doplneny obtiznosti pro Sky Math: prepnuti Easy/Medium/Hard meni generovani prikladu v cele 12-otazkove session
- upraven Flight Path: pred spawnem se 2s zobrazuje varovny marker mista priletu a runwaye jsou striktne prirazene podle typu letadla (short=PROP, medium=JET, long=JUMBO/CARGO/FAST) s barevnym rozlisenim prijmu
- upraven Duel Hangman: vyber poctu hracu ted podporuje i 1 hrace; zobrazeni hadaneho slova je drzeno v jednom radku (pri delce se posouva horizontalne misto zalomeni)
- upraven Air Radar combat feedback: po dodelani celeho letadla se zobrazi hlaseni ktere letadlo bylo sestreleno; v HUD je navic prehled kolik zasahu a letadel jeste chybi do vyhry
- upraveno pexeso (Memory): v result overlayi odstranena bounce animace score cisla

## 2026-04-30

- zaveden sjednoceny game UX system: novy `GameResult` overlay s Best / Last / Streak udajemi a "New Best!" odznakem, sdilene `GameControls` (pause + reset), `GamePauseOverlay` s Resume / Restart / Quit a `GameCountdown` 3-2-1 intro s haptickou odezvou
- per-game progres rozsiren o `lastScore`, `currentStreak` a `bestStreak`; persistovany store ma migration na verzi 2, takze stare ulozeny stav nezarane
- Reaction, Tap Rush, Sky Math, Cabin Call, Runway Landing, Memory, Quiz, Sky Defense, Air Traffic Control a Flight Path dostaly viditelnou Best plaketu, jednotny reset (a tam, kde to dava smysl, i pause), countdown pred timed koly a novy result screen
- doplneno 12 sdilenych preklady pro game UX (`gameBest`, `gameLast`, `gameStreak`, `gameNewBest`, `gamePause`, `gameResume`, `gamePaused`, `gameRestart`, `gameQuit`, `gameReady`, `gameGo`, `gameTapToStart`) napric vsemi 12 podporovanymi jazyky

## 2026-04-28

- produktovy smer zarovnan na contextual travel assistant + offline entertainment system
- zalozena PostHog analytics foundation s anonymnimi eventy a bez autocapture/session replay
- doplneny prvni eventy pro app open, onboarding, flight setup, games, articles, relax a audio
- doplnen Expo Network foundation a anonymni event zmeny konektivity
- doplnen article sync foundation s persisted cache a fallbackem na bundled content
- doplneno nastaveni, jestli se content sync smi spoustet jen pres Wi-Fi, i pres mobilni data, nebo vubec
- Settings kompaktne seskupene na app preferences, article sync a support, aby screen dal rostl prehledne
- doplneny anonymni eventy pro Settings, Profile, Home akce/doporuceni a Explore discovery controls
- potvrzeno, ze Strapi bude pouzity pouze na clanky; ostatni app data zustavaji lokalni
- overeno, ze Strapi public Articles permission funguje (`/api/articles` vraci `200`), ale endpoint zatim neobsahuje publikovana data
- article sync umi pouzit Strapi root URL a sam z ni slozi `/api/articles`; prazdna odpoved zustava bezpecne na bundled fallbacku
- privacy/documentation backlog zarovnan na anonymni analytics + budouci Strapi sync

## 2026-04-23

- zavedena a napojena centralni game registry (`data/games.ts`) napric hlavnimi konzumenty
- home/games/explore/relax/profile/settings microcopy polish
- odstranene redundantni titulky na Games/Explore (vyuziva se nav bar header)
- Games: jednodussi filtry + search + opravy text clippingu
- Explore + Home: language-ready obsah (zabraneno michani EN/CZ/DE ve vyberu)
- doplneny chybejici `cs/de` preklady u 13 EN-only clanku
- dokumentace konsolidovana do 2 hlavnich provoznich dokumentu

## 2026-04-22

- stabilizace Home layoutu a flight utility pozice
- opravena semantika editace letu
- doplneni/zarovnani copy auditu (onboarding + vysledkove hlasky)

## 5. Update Rule

Pri kazde zmene, ktera meni chovani produktu, UX flow, feature scope nebo data model:

1. aktualizuj sekci "Current Status (As-Is)"
2. pridej zaznam do "Changelog" (datum + co se zmenilo)
3. pokud zmena vytvari novou prioritu, promtni ji i do `documents/todo-and-improvements.md`
