import { defineConfig, devices } from "@playwright/test";

/**
 * Tests of the installable web app exactly as it is published (`docs/app`):
 * offline use, updates of an installed app and touch games. CI also runs them
 * in WebKit, the engine of Safari on the iPhone.
 *
 *   npm run e2e -- --config e2e/web-app.config.ts --project chromium
 */
const executablePath = process.env.E2E_CHROMIUM_PATH || undefined;

export default defineConfig({
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  outputDir: "../test-results",
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        launchOptions: executablePath ? { executablePath } : {},
      },
    },
    { name: "webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
  reporter: [["list"]],
  retries: process.env.CI ? 1 : 0,
  testDir: "./web-app",
  timeout: 90_000,
  use: { locale: "en-US", trace: "off" },
  workers: 2,
});
