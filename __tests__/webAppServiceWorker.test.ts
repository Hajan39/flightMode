import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";

const FILES = [
  "index.html",
  "games.html",
  "game/[id].html",
  "kids/index.html",
  "kids/[id].html",
];

interface Worker {
  parseRange: (header: string, size: number) => [number, number] | null;
  resolvePage: (path: string) => string;
}

function loadWorker(): Worker {
  const source = readFileSync(
    join(process.cwd(), "scripts/web-app/sw.js"),
    "utf8"
  ).replace('"__FILES__"', () => JSON.stringify(JSON.stringify(FILES)));
  const context = createContext({ self: { addEventListener: jest.fn() } });
  return runInContext(
    `${source};({ parseRange, resolvePage })`,
    context
  ) as Worker;
}

describe("web app service worker", () => {
  const { parseRange, resolvePage } = loadWorker();

  it("maps app routes to exported pages", () => {
    expect(resolvePage("")).toBe("index.html");
    expect(resolvePage("games")).toBe("games.html");
    expect(resolvePage("game/memory")).toBe("game/[id].html");
    expect(resolvePage("kids/")).toBe("kids/index.html");
    expect(resolvePage("kids/maze")).toBe("kids/[id].html");
    expect(resolvePage("nope/nothing")).toBe("index.html");
  });

  it("answers the Range requests Safari audio sends", () => {
    const range = (header: string) => {
      const result = parseRange(header, 100);
      return result && [...result];
    };
    expect(range("bytes=0-1")).toEqual([0, 1]);
    expect(range("bytes=50-")).toEqual([50, 99]);
    expect(range("bytes=0-999")).toEqual([0, 99]);
    expect(range("bytes=-10")).toEqual([90, 99]);
    expect(range("bytes=100-")).toBeNull();
    expect(range("bytes=-")).toBeNull();
  });
});
