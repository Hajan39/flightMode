// Decides the release lane for release-main.yml: "build" (native build +
// Play draft) or "ota" (JS-only update).
//
// It compares HEAD with the commit of the LAST SUCCESSFUL release run, not
// just with the previous commit. GitHub keeps only the newest pending run of
// a concurrency group, so a native change can lose its own run to a later
// JS-only push; diffing from the last successful release still sees it and
// picks the build lane. When in doubt (no base, git error) the answer is
// "build" — the safe lane.
//
// Usage:
//   node scripts/release-lane.mjs                 (CI: GITHUB_* env + git)
//   node scripts/release-lane.mjs --files a b c   (prints the lane for files)
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

/** Files whose change needs a new native binary (keep in sync with CLAUDE.md). */
const BUILD_FILES = new Set([
  "app.json",
  "app.config.js",
  "app.config.ts",
  "eas.json",
  "package.json",
  "package-lock.json",
  "babel.config.js",
  "metro.config.js",
]);
const BUILD_DIRS = ["plugins/", "modules/", "android/", "ios/"];

export function needsBuild(file) {
  return (
    BUILD_FILES.has(file) || BUILD_DIRS.some((dir) => file.startsWith(dir))
  );
}

export function decideLane(files) {
  return files.some(needsBuild) ? "build" : "ota";
}

function git(args) {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return result.status === 0 ? result.stdout : null;
}

const SHA_RE = /^[0-9a-f]{40}$/;

/** Newest successful release run on main whose commit is an ancestor of HEAD. */
async function lastReleasedSha(repo, token, head) {
  const response = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/release-main.yml/runs?branch=main&status=success&per_page=30`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!response.ok) {
    return null;
  }
  const data = await response.json();
  for (const run of data.workflow_runs ?? []) {
    const sha = run.head_sha;
    if (
      typeof sha === "string" &&
      SHA_RE.test(sha) &&
      sha !== head &&
      git(["merge-base", "--is-ancestor", sha, head]) !== null
    ) {
      return sha;
    }
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--files") {
    console.log(decideLane(args.slice(1)));
    return;
  }

  const head = (git(["rev-parse", "HEAD"]) ?? "").trim();
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  let base = null;
  if (repo && token && head) {
    try {
      base = await lastReleasedSha(repo, token, head);
    } catch {
      base = null;
    }
  }
  let source = "last successful release";
  if (!base) {
    base = (git(["rev-parse", "HEAD~1"]) ?? "").trim() || null;
    source = "previous commit (no earlier successful release found)";
  }

  const diff = base ? git(["diff", "--name-only", base, head]) : null;
  let lane = "build";
  let reason = "could not compute the diff — using the safe lane";
  if (diff !== null) {
    const files = diff.split("\n").filter(Boolean);
    lane = decideLane(files);
    const native = files.filter(needsBuild);
    reason =
      lane === "build"
        ? `native-sensitive files changed: ${native.slice(0, 10).join(", ")}`
        : `${files.length} changed file(s), none native-sensitive`;
  }

  console.log(`Base: ${base ?? "none"} (${source})`);
  console.log(`Release lane: ${lane} — ${reason}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `value=${lane}\nshould_build=${lane === "build"}\n`
    );
  }
}

await main();
