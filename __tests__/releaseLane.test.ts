/**
 * Release-lane decision (scripts/release-lane.mjs): which changed files need
 * a native build instead of an OTA update.
 */
import { spawnSync } from "node:child_process";

function lane(files: string[]) {
  const result = spawnSync(
    process.execPath,
    ["scripts/release-lane.mjs", "--files", ...files],
    { encoding: "utf8" }
  );
  return result.status === 0 ? result.stdout.trim() : "failed";
}

describe("release lane", () => {
  it("JS, translations, data and docs go out as OTA", () => {
    expect(
      lane([
        "app/(tabs)/index.tsx",
        "i18n/locales/cs.ts",
        "data/content.json",
        "CHANGELOG.md",
        "assets/images/icon.png",
      ])
    ).toBe("ota");
    expect(lane([])).toBe("ota");
  });

  it.each([
    "app.json",
    "app.config.ts",
    "eas.json",
    "package.json",
    "package-lock.json",
    "babel.config.js",
    "metro.config.js",
    "plugins/withSomething.js",
    "modules/play-games/android/build.gradle",
    "android/app/build.gradle",
    "ios/Podfile",
  ])("%s needs a native build", (file) => {
    expect(lane(["utils/a.ts", file])).toBe("build");
  });

  it("only root-level config files count", () => {
    expect(lane(["services/flight-lookup/package.json"])).toBe("ota");
    expect(lane(["docs/app.json"])).toBe("ota");
  });
});
