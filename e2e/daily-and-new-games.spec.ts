import type { Page } from "@playwright/test";

import { expect, seedSettings, test } from "./fixtures";

/** Daily game #2 (28 December 2026) is Number Guess with this secret. */
const DAY_TWO = new Date(2026, 11, 28, 12);
const SECRET = "43626";
const BANNER_DONE = /#2 .*Today's score: 704/;

const enter = async (page: Page, digits: string) => {
  await [...digits].reduce(
    (done, digit) =>
      done.then(() =>
        // The key, not the cells of the grid.
        page.getByRole("button", { exact: true, name: digit }).click()
      ),
    Promise.resolve()
  );
  await page.getByRole("button", { name: "ENTER" }).click();
};

test("the daily game is the date's level and its first result counts", async ({
  page,
}) => {
  await page.clock.setFixedTime(DAY_TWO);
  await seedSettings(page);
  await page.goto("/");
  await page.getByText("Play Challenge").click();
  await expect(page.getByText("Daily game #2")).toBeVisible();

  await page.getByRole("button", { name: "5 digits" }).click();
  // A guess stays used after leaving in the middle.
  await enter(page, "11111");
  await page.goto("/");
  await page.getByText("Resume", { exact: true }).click();
  await expect(page.getByText("1", { exact: true })).toHaveCount(6);
  await enter(page, SECRET);
  await expect(page.getByText(BANNER_DONE)).toBeVisible();
  // One try a day: no way to start over, now or later.
  await expect(page.getByRole("button", { name: "Quit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play Again" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Restart" })).toHaveCount(0);

  await page.goto("/");
  await expect(page.getByText("Today's score: 704")).toBeVisible();
  await expect(page.getByText("Share result")).toBeVisible();

  await page.getByText("Today's score: 704").click();
  await expect(page.getByText("A new challenge comes tomorrow")).toBeVisible();
  await expect(page.getByRole("button", { name: "5 digits" })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Play outside the challenge" })
    .click();
  await expect(page.getByRole("button", { name: "5 digits" })).toBeVisible();
  await expect(page.getByText("Daily game #2")).toHaveCount(0);
});

test("map game: pin, confirm, next place", async ({ page }) => {
  await seedSettings(page);
  await page.goto("/game/map-pin");
  await page.getByRole("button", { name: "Whole world" }).click();
  await expect(page.getByText("Round 1/8")).toBeVisible();
  const confirm = page.getByRole("button", { name: "Confirm" });
  await expect(confirm).toBeDisabled();
  await page.getByTestId("world-map").click();
  await confirm.click();
  await expect(page.getByText("km away")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Round 2/8")).toBeVisible();
});

test("mini golf: a drag plays a stroke", async ({ page }) => {
  await seedSettings(page);
  await page.goto("/game/mini-golf");
  await page.getByRole("button", { exact: true, name: "Level 2" }).click();
  await expect(page.getByText("Strokes: 0")).toBeVisible();
  const box = await page.getByTestId("golf-field").boundingBox();
  if (!box) {
    throw new Error("no golf field");
  }
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText("Strokes: 1")).toBeVisible();
});
