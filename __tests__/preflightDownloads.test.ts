/**
 * Preflight "optional downloads": every row tells what is really stored, and
 * the button fetches everything on purpose. Plus the converter's feedback for
 * "Update rates now" (same states, same wording).
 */
import "./helpers/gameMocks";

const mockFiles = new Set<string>();
const mockPush = jest.fn();
let mockImageFails = false;
jest.mock("expo-file-system/legacy", () => ({
  createDownloadResumable: (_url: string, uri: string) => ({
    cancelAsync: async () => undefined,
    downloadAsync: () => {
      if (mockImageFails) {
        return Promise.reject(new Error("no route"));
      }
      mockFiles.add(uri);
      return Promise.resolve({ headers: {}, status: 200, uri });
    },
  }),
  deleteAsync: (uri: string) => {
    mockFiles.delete(uri);
    return Promise.resolve();
  },
  documentDirectory: "file:///docs/",
  getInfoAsync: async (uri: string) => ({
    exists: mockFiles.has(uri) || uri.endsWith("/article_images/"),
    size: 10,
  }),
  moveAsync: ({ from, to }: { from: string; to: string }) => {
    mockFiles.delete(from);
    mockFiles.add(to);
    return Promise.resolve();
  },
  readDirectoryAsync: async () => [],
}));
jest.mock("@/utils/fileStorage", () => ({
  fileStorage: {
    getItem: async () => null,
    removeItem: async () => undefined,
    setItem: async () => undefined,
  },
}));
jest.mock("@/utils/analytics", () => ({
  captureAnalyticsEvent: jest.fn(),
  normalizeRouteSource: () => "unknown",
}));
jest.mock("@/components/usePushGuard", () => ({
  usePushGuard: () => mockPush,
}));

import { createHash } from "node:crypto";
import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ConverterScreen from "@/app/converter";
import PreflightScreen from "@/app/preflight";
import { useContentStore } from "@/store/useContentStore";
import { useImageCacheStore } from "@/store/useImageCacheStore";
import { useNetworkStore } from "@/store/useNetworkStore";
import { useQuizPackStore } from "@/store/useQuizPackStore";
import { useRatesStore } from "@/store/useRatesStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { decideDownloadState } from "@/utils/contentSync";

const PACK = JSON.stringify({
  questions: [
    {
      answer: 0,
      category: "geography",
      difficulty: 1,
      explanation: "",
      id: "geo-9001",
      options: ["a", "b", "c", "d"],
      question: "Which?",
    },
  ],
});
const RATES = Object.fromEntries(
  ["USD", "EUR", "CZK", "GBP", "JPY", "CHF", "PLN", "SEK", "NOK", "DKK"].map(
    (code) => [code, 1]
  )
);

const requests: string[] = [];
let failing: string | null = null;
function answer(url: string) {
  requests.push(url);
  if (failing && url.includes(failing)) {
    return { ok: false, status: 503 };
  }
  let body: unknown = { items: [], version: "v9" };
  if (url.includes("er-api")) {
    body = { rates: RATES, result: "success", time_last_update_unix: 1.7e9 };
  } else if (url.endsWith("index.json")) {
    const sha256 = createHash("sha256").update(PACK).digest("hex");
    body = {
      packs: [{ count: 1, file: "pack-001.json", id: "pack-001", sha256 }],
      version: "q1",
    };
  }
  return {
    headers: { get: () => null },
    json: async () => body,
    ok: true,
    status: 200,
    text: async () => PACK,
  };
}

// The shared expo-router mock (helpers/gameMocks) has no route params.
Object.assign(jest.requireMock("expo-router"), {
  useLocalSearchParams: () => ({}),
});

let view: ReactTestRenderer;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 40; i += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: lets every queued step run
      await new Promise((resolve) => setImmediate(resolve));
    }
  });
async function open(screen: typeof PreflightScreen) {
  await act(() => {
    view = create(createElement(screen));
  });
  await settle();
}
/** All rendered text, in order. */
const texts = () => {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") {
      out.push(node);
    } else if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node) {
      walk((node as { children: unknown }).children);
    }
  };
  walk(view.toJSON());
  return out;
};
/** Presses the innermost pressable that contains `label`. */
async function press(label: string) {
  const matches = view.root.findAll(
    (n) =>
      typeof n.props.onPress === "function" &&
      n.findAll((c) => c.props.children === label).length > 0
  );
  await act(() => {
    matches.at(-1)?.props.onPress();
  });
  await settle();
}
const count = (label: string) => texts().filter((s) => s === label).length;

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(async () => {
  requests.length = 0;
  failing = null;
  mockImageFails = false;
  mockFiles.clear();
  mockPush.mockClear();
  Object.defineProperty(global, "fetch", {
    configurable: true,
    value: jest.fn(async (url: string) => answer(url)),
    writable: true,
  });
  await settle();
  useContentStore.getState().clearSyncedContent();
  useQuizPackStore.getState().clearPacks();
  useRatesStore.getState().clearRates();
  await useImageCacheStore.getState().clearCache();
  useSettingsStore.setState({ syncNetworkPolicy: "wifi_only" });
  useNetworkStore.setState({ isInternetReachable: true, type: "WIFI" });
});

afterEach(async () => {
  await act(() => view?.unmount());
});

test("decideDownloadState", () => {
  const base = {
    allowed: true,
    failed: false,
    online: true,
    stored: false,
    syncing: false,
  };
  expect(decideDownloadState(base)).toBe("missing");
  expect(decideDownloadState({ ...base, syncing: true })).toBe("downloading");
  expect(decideDownloadState({ ...base, failed: true, stored: true })).toBe(
    "failed"
  );
  expect(decideDownloadState({ ...base, allowed: false })).toBe("blocked");
  const offline = { ...base, allowed: false, online: false };
  expect(decideDownloadState(offline)).toBe("offline");
  expect(decideDownloadState({ ...offline, stored: true })).toBe("stored");
});

describe("preflight", () => {
  test("nothing downloaded → one tap stores all four and says so", async () => {
    await open(PreflightScreen);
    expect(count("preflightDownloadMissing")).toBe(4);
    expect(count("preflightDownloadBundledOnly")).toBe(1);
    expect(texts()).toContain(
      "preflightDownloadQuizCount(bundled=100,downloaded=0)"
    );
    expect(count("preflightDownloadAllStored")).toBe(0);

    await press("preflightRefresh");
    expect(requests.map((u) => u.split("/").pop())).toEqual([
      "feed.json",
      "index.json",
      "pack-001.json",
      "USD",
    ]);
    expect(texts()).toContain(
      "preflightDownloadQuizCount(bundled=100,downloaded=1)"
    );
    const { cache } = useImageCacheStore.getState();
    const total = Object.keys(cache).length;
    expect(total).toBeGreaterThan(0);
    expect(texts()).toContain(
      `preflightDownloadImagesCount(cached=${total},total=${total})`
    );
    expect(count("preflightDownloadMissing")).toBe(0);
    expect(count("preflightDownloadAllStored")).toBe(1);
  });

  test("a failed download is named, blocks the all-stored message and retries at once", async () => {
    failing = "content/quiz";
    await open(PreflightScreen);
    await press("preflightRefresh");
    // The quiz row and the button.
    expect(count("preflightRefreshFailed")).toBe(2);
    expect(count("preflightDownloadAllStored")).toBe(0);

    failing = null;
    requests.length = 0;
    await press("preflightDownloadQuiz"); // the row itself retries only quiz
    expect(requests).toHaveLength(2);
    expect(count("preflightDownloadAllStored")).toBe(1);
  });

  test("failed images: the count stays honest", async () => {
    mockImageFails = true;
    await open(PreflightScreen);
    await press("preflightRefresh");
    expect(texts().some((s) => s.includes("Count(cached=0,total="))).toBe(true);
    expect(count("preflightDownloadAllStored")).toBe(0);
  });

  test("blocked by the sync setting: says so, fetches nothing, opens Settings", async () => {
    useNetworkStore.setState({ type: "CELLULAR" });
    await open(PreflightScreen);
    expect(count("preflightRefreshBlocked")).toBe(4); // one per row
    expect(count("a11yOpenSettings")).toBeGreaterThan(0); // the button
    await press("preflightDownloadRates");
    expect(mockPush).toHaveBeenCalledWith("/settings");
    expect(requests).toEqual([]);
  });

  test("offline: missing rows ask for a connection, stored ones stay stored", async () => {
    useRatesStore.setState({ rates: RATES, ratesAsOf: "2026-01-02" });
    useNetworkStore.setState({ isInternetReachable: false, type: "NONE" });
    await open(PreflightScreen);
    expect(count("preflightDownloadOffline")).toBe(3);
    expect(texts()).toContain("converterRatesLive(date=2026-01-02)");
    expect(count("preflightRefresh")).toBe(0);
  });
});

describe("converter: Update rates now", () => {
  test("failure and policy block are both reported", async () => {
    failing = "er-api";
    await open(ConverterScreen);
    await press("converterRatesRefresh");
    expect(count("preflightRefreshFailed")).toBe(1);

    failing = null;
    await press("converterRatesRefresh");
    expect(count("preflightRefreshFailed")).toBe(0);

    await act(() => {
      useSettingsStore.setState({ syncNetworkPolicy: "off" });
    });
    await press("converterRatesRefresh");
    expect(count("preflightRefreshBlocked")).toBe(1);
  });
});
