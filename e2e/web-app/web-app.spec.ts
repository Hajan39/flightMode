import { test as base, expect, type Page } from "@playwright/test";

import { PagesServer } from "./server";

const FONT = /\.(ttf|woff2?)$/;
const KNOWN_ERRORS = /Minified React error #418|AbortError/;

const test = base.extend<{ app: string; pages: PagesServer }>({
  app: async ({ context, page, pages }, use) => {
    const url = await pages.start();
    const errors: string[] = [];
    // What happened around an error (printed only when a test fails).
    const started = Date.now();
    const timeline: string[] = [];
    const log = (what: string) =>
      timeline.push(`${Date.now() - started} ms ${what}`);
    page.on("framenavigated", (frame) => log(`page ${frame.url()}`));
    page.on("domcontentloaded", () => log("content loaded"));
    page.on("load", () => log("load"));
    page.on("request", (request) => {
      if (request.isNavigationRequest() || FONT.test(request.url())) {
        log(`request ${request.url()}`);
      }
    });
    page.on("requestfinished", (request) => {
      if (FONT.test(request.url())) {
        log(`finished ${request.url()}`);
      }
    });
    page.on("requestfailed", (request) =>
      log(`FAILED ${request.url()} ${request.failure()?.errorText}`)
    );
    page.on("pageerror", (error) => {
      log(`ERROR ${error.name} ${error.message} ${error.stack}`);
      if (!KNOWN_ERRORS.test(`${error.name} ${error.message}`)) {
        errors.push(error.message);
      }
    });
    await context.addInitScript(() => {
      // Opened from the Home Screen, onboarding done.
      Object.defineProperty(navigator, "standalone", { get: () => true });
      if (!localStorage.getItem("settings")) {
        localStorage.setItem(
          "settings",
          JSON.stringify({
            state: { isFirstLaunch: false, kidsMode: false, language: "en" },
            version: 0,
          })
        );
      }
    });
    await use(url);
    expect(errors, `uncaught page errors\n${timeline.join("\n")}`).toEqual([]);
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright needs the pattern
  pages: async ({}, use) => {
    const pages = new PagesServer();
    await use(pages);
    await pages.stop();
  },
});

/**
 * Waits for the icon fonts. Leaving a page earlier cancels a download, which
 * WebKit reports as an uncaught NetworkError of the page.
 */
async function iconsLoaded(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const icons = [...document.fonts].filter((font) =>
          /ionicons|material-community/i.test(font.family)
        );
        return (
          icons.some((font) => font.status === "loaded") &&
          icons.every((font) => font.status !== "loading")
        );
      })
    )
    .toBe(true);
}

/** Opens the app and waits until everything is stored on the device. */
async function install(page: Page, app: string) {
  await page.goto(app);
  await expect(
    page.getByText("The app now works without internet")
  ).toBeVisible({ timeout: 60_000 });
  await iconsLoaded(page);
}

const cacheNames = (page: Page) => page.evaluate(() => caches.keys());

test("works without internet after the first start", async ({
  app,
  page,
  pages,
}) => {
  await install(page, app);
  await pages.stop();
  for (const [path, text] of [
    ["", "Play Challenge"],
    ["games", "Mini Golf"],
    ["game/chess", "Two players"],
    ["game/darts", "Two players"],
    ["game/map-pin", "Whole world"],
    ["settings", "Version"],
  ]) {
    await page.goto(app + path);
    await expect(page.getByText(text).first()).toBeVisible();
    await iconsLoaded(page);
  }
});

test("an installed app offers the new version and loads it", async ({
  app,
  page,
  pages,
}) => {
  await install(page, app);
  const [first] = await cacheNames(page);
  pages.publishNewVersion();

  // The next start still shows the stored version, then offers the new one.
  await page.goto(app);
  const offer = page.getByText("A new version is ready");
  await expect(offer).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("body[data-build=next]")).toHaveCount(0);
  await offer.click();
  await expect(page.locator("body[data-build=next]")).toHaveCount(1);
  await expect.poll(() => cacheNames(page)).toEqual(["flightmode-app-next"]);
  expect(first).not.toBe("flightmode-app-next");
  await iconsLoaded(page);

  await pages.stop();
  await page.goto(`${app}game/mini-golf`);
  await expect(
    page.getByRole("button", { name: "Level 1" }).first()
  ).toBeVisible();
});

test("a game opened from the old version still works during an update", async ({
  app,
  page,
  pages,
}) => {
  await install(page, app);
  await page.goto(`${app}games`);
  await iconsLoaded(page);
  pages.publishNewVersion();
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.update();
  });
  await expect(page.getByText("A new version is ready")).toBeVisible({
    timeout: 60_000,
  });
  // The old files are gone from the server, but not from the phone.
  await pages.stop();
  await page.getByRole("textbox", { name: "Search games" }).fill("2048");
  await page.getByRole("button", { name: /2048/ }).first().click();
  await expect(page).toHaveURL(/twenty-forty-eight/);
});

test("mini golf reacts to a dragging finger, not the browser", async ({
  app,
  page,
}) => {
  await install(page, app);
  await page.goto(`${app}game/mini-golf`);
  await page.getByRole("button", { exact: true, name: "Level 2" }).click();
  const field = page.getByTestId("golf-field");
  await expect(field).toHaveCSS("touch-action", "none");
  await dragBack(page, "golf-field");
  await expect(page.getByText("Strokes: 1")).toBeVisible();
});

test("pool: a drag shoots and the shot is counted", async ({ app, page }) => {
  await install(page, app);
  await page.goto(`${app}game/pool`);
  await page.getByRole("button", { name: "Clear the table alone" }).click();
  await expect(page.getByTestId("pool-table")).toHaveCSS(
    "touch-action",
    "none"
  );
  await dragBack(page, "pool-table");
  await expect(page.getByText(/Shots: [12]/)).toBeVisible();
});

test("darts: hold and let go throws a dart", async ({ app, page }) => {
  await install(page, app);
  await page.goto(`${app}game/darts`);
  await page.getByRole("button", { name: "Two players" }).click();
  const board = page.getByTestId("dartboard");
  await expect(board).toHaveCSS("touch-action", "none");
  const box = await board.boundingBox();
  if (!box) {
    throw new Error("no dartboard");
  }
  await expect(page.getByText("·", { exact: true })).toHaveCount(3);
  const steps = [0, 0.02, 0.04];
  await touch(
    page,
    "dartboard",
    [...steps.map((d) => [0.5 + d, 0.6] as const)],
    400
  );
  await expect(page.getByText("·", { exact: true })).toHaveCount(2);
});

test("chess: the computer answers and a move can be taken back", async ({
  app,
  page,
}) => {
  await install(page, app);
  await page.goto(`${app}game/chess`);
  await page
    .getByRole("button", { name: "Against the computer: Easy" })
    .click();
  await page.getByRole("button", { name: "e2, Pawn, White" }).click();
  await page.getByRole("button", { exact: true, name: "e4" }).click();
  await expect(page.getByText(/Your turn/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "e4, Pawn, White" })
  ).toBeVisible();
  const black = page.getByRole("button", { name: /[a-h][78], .*Black/ });
  await expect(black).toHaveCount(15);
  // Leaving keeps the game.
  await page.goto(`${app}game/chess`);
  await page.getByRole("button", { name: /^Resume/ }).click();
  await expect(black).toHaveCount(15);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(black).toHaveCount(16);
  await expect(
    page.getByRole("button", { name: "e2, Pawn, White" })
  ).toBeVisible();
});

/** One finger on an element, positions as shares of its size. */
async function touch(
  page: Page,
  testId: string,
  path: readonly (readonly [number, number])[],
  holdMs: number
) {
  await page.getByTestId(testId).evaluate(
    async (element, { hold, points }) => {
      const box = element.getBoundingClientRect();
      const send = (type: string, [x, y]: readonly [number, number]) => {
        const at = {
          clientX: box.left + x * box.width,
          clientY: box.top + y * box.height,
        };
        const finger = {
          ...at,
          identifier: 1,
          pageX: at.clientX,
          pageY: at.clientY,
          target: element,
        };
        // Safari has no public Touch constructor on every platform, so the
        // event carries plain objects, which is all the app reads.
        const event = new Event(type, { bubbles: true, cancelable: true });
        const list = type === "touchend" ? [] : [finger];
        Object.assign(event, { changedTouches: [finger], touches: list });
        element.dispatchEvent(event);
      };
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
      send("touchstart", points[0]);
      for (const point of points.slice(1)) {
        await wait(hold / points.length);
        send("touchmove", point);
      }
      await wait(hold / points.length);
      send("touchend", points.at(-1) ?? points[0]);
    },
    { hold: holdMs, points: path }
  );
}

const dragBack = (page: Page, testId: string) =>
  touch(
    page,
    testId,
    [
      [0.5, 0.5],
      [0.51, 0.58],
      [0.52, 0.68],
    ],
    300
  );
