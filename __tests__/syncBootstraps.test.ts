/**
 * The sync bootstraps must wait for their store AND settings to hydrate, and
 * image sync must re-download a cached entry whose file is gone.
 */
const mockFiles = new Map<string, string>();
let mockReleaseRead: () => void = () => undefined;
let mockReadGate: Promise<void> = Promise.resolve();
const mockDownload = jest.fn();

jest.mock("expo-file-system/legacy", () => ({
  createDownloadResumable: (url: string, uri: string) => ({
    cancelAsync: async () => undefined,
    downloadAsync: async () => {
      await mockDownload(url);
      mockFiles.set(uri, "png");
      return { headers: {}, status: 200, uri };
    },
  }),
  deleteAsync: (uri: string) => {
    mockFiles.delete(uri);
    return Promise.resolve();
  },
  documentDirectory: "file:///new-container/docs/",
  getInfoAsync: async (uri: string) => ({
    exists: mockFiles.has(uri) || uri.endsWith("/article_images/"),
    size: mockFiles.get(uri)?.length ?? 0,
  }),
  moveAsync: ({ from, to }: { from: string; to: string }) => {
    mockFiles.set(to, mockFiles.get(from) ?? "");
    mockFiles.delete(from);
    return Promise.resolve();
  },
  readAsStringAsync: async (uri: string) => {
    await mockReadGate;
    return mockFiles.get(uri);
  },
  readDirectoryAsync: async (dir: string) =>
    [...mockFiles.keys()]
      .filter((uri) => uri.startsWith(dir))
      .map((uri) => uri.slice(dir.length)),
  writeAsStringAsync: (uri: string, value: string) => {
    mockFiles.set(uri, value);
    return Promise.resolve();
  },
}));
jest.mock("@/utils/analytics", () => ({ captureAnalyticsEvent: jest.fn() }));

import type TestRendererType from "react-test-renderer";

/** react + renderer, re-required after every `jest.resetModules()` (one React instance). */
let rt: {
  act: typeof import("react-test-renderer").act;
  create: typeof TestRendererType.create;
  createElement: typeof import("react").createElement;
};

const CONTENT_FILE = "file:///new-container/docs/persist_content_sync.json";
const IMAGE_URL = "https://img.example/a.png";
const IMAGE_DIR = "file:///new-container/docs/article_images/";
/** Enough microtasks to download every bundled article image. */
const ALL_IMAGES = 6000;

function asyncStorage() {
  const mod = require("@react-native-async-storage/async-storage");
  return (mod.default ??
    mod) as typeof import("@react-native-async-storage/async-storage").default;
}

const flush = async (times = 30) => {
  await rt.act(async () => {
    for (let i = 0; i < times; i += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: draining the microtask queue on purpose
      await Promise.resolve();
    }
  });
};

let fetchMock: jest.Mock;
function installFetchMock() {
  Object.defineProperty(global, "fetch", {
    configurable: true,
    value: fetchMock,
    writable: true,
  });
}
let renderer: TestRendererType.ReactTestRenderer | null = null;

beforeAll(() => {
  // React 19 act() environment flag for react-test-renderer.
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(async () => {
  jest.resetModules();
  rt = {
    act: require("react-test-renderer").act,
    create: require("react-test-renderer").create,
    createElement: require("react").createElement,
  };
  mockFiles.clear();
  mockDownload.mockReset();
  await asyncStorage().clear();
  await asyncStorage().setItem(
    "settings",
    JSON.stringify({
      state: { syncNetworkPolicy: "wifi_and_mobile" },
      version: 0,
    })
  );
  mockReadGate = new Promise((r) => {
    mockReleaseRead = r;
  });
  fetchMock = jest.fn(() => new Promise(() => undefined));
  installFetchMock();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(async () => {
  if (renderer) {
    const r = renderer;
    await rt.act(() => {
      r.unmount();
    });
    renderer = null;
  }
  jest.restoreAllMocks();
});

function online() {
  require("@/store/useNetworkStore").useNetworkStore.setState({
    isInternetReachable: true,
    type: "WIFI",
  });
}

async function mount(path: string) {
  const Component = require(path).default;
  // Loading react-native installs its own global fetch — put the mock back.
  installFetchMock();
  await rt.act(() => {
    renderer = rt.create(rt.createElement(Component));
  });
}

describe("ContentSyncBootstrap", () => {
  test("does not sync until the feed file loaded, then honours its cooldown", async () => {
    mockFiles.set(
      CONTENT_FILE,
      JSON.stringify({
        state: { etag: '"e"', items: [], lastSyncAt: Date.now(), version: "v" },
        version: 0,
      })
    );
    online();
    await mount("@/components/ContentSyncBootstrap");
    await flush();
    const { useContentStore } = require("@/store/useContentStore");
    expect(useContentStore.persist.hasHydrated()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    mockReleaseRead();
    await flush();
    expect(useContentStore.persist.hasHydrated()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled(); // fresh lastSyncAt → cooldown
    expect(useContentStore.getState().status).toBe("skipped");
  });

  test("syncs once hydrated when the cooldown has passed", async () => {
    mockFiles.set(
      CONTENT_FILE,
      JSON.stringify({
        state: { etag: '"e"', items: [], lastSyncAt: 1, version: "v" },
        version: 0,
      })
    );
    online();
    await mount("@/components/ContentSyncBootstrap");
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    mockReleaseRead();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("RatesSyncBootstrap", () => {
  test("waits for the rates store and honours the 12 h cooldown", async () => {
    await asyncStorage().setItem(
      "exchange_rates",
      JSON.stringify({
        state: { lastSyncAt: Date.now(), rates: { EUR: 0.9 }, ratesAsOf: "x" },
        version: 0,
      })
    );
    online();
    await mount("@/components/RatesSyncBootstrap");
    await flush();
    const { useRatesStore } = require("@/store/useRatesStore");
    expect(useRatesStore.persist.hasHydrated()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useRatesStore.getState().rates).toEqual({ EUR: 0.9 });
  });
});

describe("ImageSyncBootstrap", () => {
  function withArticle() {
    require("@/store/useContentStore").useContentStore.setState({
      items: [
        {
          body: { en: "b" },
          category: { en: "c" },
          id: "img-article",
          image: IMAGE_URL,
          readTime: 1,
          title: { en: "t" },
        },
      ],
    });
  }

  test("re-downloads a cached image whose file no longer exists", async () => {
    await asyncStorage().setItem(
      "image_cache",
      JSON.stringify({
        // v0: absolute URI from the old iOS container.
        state: {
          cache: { [IMAGE_URL]: "file:///old/docs/article_images/a1.png" },
        },
        version: 0,
      })
    );
    mockReleaseRead();
    online();
    withArticle();
    await mount("@/components/ImageSyncBootstrap");
    await flush(ALL_IMAGES);
    expect(mockDownload).toHaveBeenCalledWith(IMAGE_URL);
    const { useImageCacheStore } = require("@/store/useImageCacheStore");
    const { imageFilenameForUrl } = require("@/utils/imageSync");
    const name = imageFilenameForUrl(IMAGE_URL);
    expect(useImageCacheStore.getState().cache[IMAGE_URL]).toBe(name);
    expect(mockFiles.has(`${IMAGE_DIR}${name}`)).toBe(true);
  });

  test("keeps a cached image whose file exists (resolved in the new container)", async () => {
    await asyncStorage().setItem(
      "image_cache",
      JSON.stringify({
        state: {
          cache: { [IMAGE_URL]: "file:///old/docs/article_images/a1.png" },
        },
        version: 0,
      })
    );
    mockFiles.set("file:///new-container/docs/article_images/a1.png", "png");
    mockReleaseRead();
    online();
    withArticle();
    await mount("@/components/ImageSyncBootstrap");
    await flush(ALL_IMAGES);
    expect(mockDownload).toHaveBeenCalled(); // the bundled articles' images
    expect(mockDownload).not.toHaveBeenCalledWith(IMAGE_URL);
    const { useImageCacheStore } = require("@/store/useImageCacheStore");
    expect(useImageCacheStore.getState().cache[IMAGE_URL]).toBe("a1.png");
  });

  test("leftover .part files of a killed download are removed", async () => {
    const leftover = `${IMAGE_DIR}0123456789abcdef.jpg.part`;
    mockFiles.set(leftover, "trunc");
    mockReleaseRead();
    online();
    await mount("@/components/ImageSyncBootstrap");
    await flush(ALL_IMAGES);
    expect(mockFiles.has(leftover)).toBe(false);
    expect([...mockFiles.keys()].some((f) => f.endsWith(".part"))).toBe(false);
  });

  test("a file no cache entry vouches for (killed old version) is downloaded again", async () => {
    mockReleaseRead();
    online();
    withArticle();
    const { imageFilenameForUrl } = require("@/utils/imageSync");
    const file = `${IMAGE_DIR}${imageFilenameForUrl(IMAGE_URL)}`;
    mockFiles.set(file, "truncated");
    await mount("@/components/ImageSyncBootstrap");
    await flush(ALL_IMAGES);
    expect(mockDownload).toHaveBeenCalledWith(IMAGE_URL);
    expect(mockFiles.get(file)).toBe("png");
  });
});

describe("syncArticleImages", () => {
  async function load() {
    mockReleaseRead();
    online();
    const mod =
      require("@/utils/imageSync") as typeof import("@/utils/imageSync");
    const { useImageCacheStore } = require("@/store/useImageCacheStore");
    const { useSettingsStore } = require("@/store/useSettingsStore");
    await flush();
    return { ...mod, useImageCacheStore, useSettingsStore };
  }

  test("returns what is stored; gives up after 3 unanswered downloads", async () => {
    const { syncArticleImages, useImageCacheStore } = await load();
    mockDownload.mockRejectedValue(new Error("no route"));
    const failed = await syncArticleImages();
    expect(failed.cached).toBe(0);
    expect(mockDownload).toHaveBeenCalledTimes(3);
    expect(useImageCacheStore.getState().status).toBe("error");

    mockDownload.mockReset();
    const done = await syncArticleImages({ retryFailed: "now" });
    expect(done.total).toBeGreaterThan(3);
    expect(done.cached).toBe(done.total);
    expect(useImageCacheStore.getState().status).toBe("success");
  });

  test("the sync policy blocks even a manual download", async () => {
    const { syncArticleImages, useSettingsStore } = await load();
    useSettingsStore.setState({ syncNetworkPolicy: "off" });
    const counts = await syncArticleImages({ retryFailed: "now" });
    expect(counts.cached).toBe(0);
    expect(mockDownload).not.toHaveBeenCalled();
  });
});

describe("retry when the app comes to the foreground", () => {
  const MINUTES = 60 * 1000;
  let toForeground: () => Promise<void>;
  let now: number;

  beforeEach(() => {
    const listeners = new Set<(s: string) => void>();
    const { AppState } = require("react-native");
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((...args: unknown[]) => {
        const listener = args[1] as (s: string) => void;
        listeners.add(listener);
        return { remove: () => listeners.delete(listener) };
      });
    toForeground = async () => {
      for (const listener of listeners) {
        listener("active");
      }
      await flush(ALL_IMAGES);
    };
    now = Date.now();
    jest.spyOn(Date, "now").mockImplementation(() => now);
    mockReleaseRead();
    fetchMock.mockImplementation(async () => ({ ok: false, status: 503 }));
    mockDownload.mockRejectedValue(new Error("no route"));
    online();
  });

  test.each([
    ["ContentSyncBootstrap", () => fetchMock],
    ["RatesSyncBootstrap", () => fetchMock],
    ["QuizSyncBootstrap", () => fetchMock],
    ["ImageSyncBootstrap", () => mockDownload],
  ])("%s: once the backoff is over, not before", async (name, requests) => {
    await mount(`@/components/${name}`);
    await flush(ALL_IMAGES);
    const first = requests().mock.calls.length;
    expect(first).toBeGreaterThan(0);

    // No request storm: coming back again and again within the backoff.
    now += 1 * MINUTES;
    if (name === "ImageSyncBootstrap") {
      // (The three failed images stay blocked; the untried ones go on.)
      mockDownload.mockReset();
      await toForeground();
      const { calls } = mockDownload.mock;
      expect(calls.length).toBeGreaterThan(0);
      mockDownload.mockClear();
      await toForeground();
      expect(mockDownload).not.toHaveBeenCalled();
      now += 5 * MINUTES;
      await toForeground();
      expect(mockDownload).toHaveBeenCalledTimes(3);
      return;
    }
    await toForeground();
    await toForeground();
    expect(requests()).toHaveBeenCalledTimes(first);

    now += 5 * MINUTES;
    await toForeground();
    expect(requests()).toHaveBeenCalledTimes(first * 2);
  });

  test("does nothing in kids mode", async () => {
    await mount("@/components/ContentSyncBootstrap");
    await flush();
    const first = fetchMock.mock.calls.length;
    require("@/store/useSettingsStore").useSettingsStore.setState({
      kidsMode: true,
    });
    now += 10 * MINUTES;
    await toForeground();
    expect(fetchMock).toHaveBeenCalledTimes(first);
  });
});
