jest.mock("@/utils/analytics", () => ({ captureAnalyticsEvent: jest.fn() }));

import { useContentStore } from "@/store/useContentStore";
import { useNetworkStore } from "@/store/useNetworkStore";
import { useRatesStore } from "@/store/useRatesStore";
import { useSettingsStore } from "@/store/useSettingsStore";

describe("content sync after a failure", () => {
  test("does not refetch in a loop when the feed request fails", async () => {
    useSettingsStore.setState({ syncNetworkPolicy: "wifi_and_mobile" });
    useNetworkStore.setState({
      isInternetReachable: true,
      type: "wifi",
    } as never);
    const fetchMock = jest.fn(async () => ({ ok: false, status: 404 }));
    global.fetch = fetchMock as never;

    await useContentStore.getState().syncContent();
    expect(useContentStore.getState().status).toBe("error");
    // The bootstrap effect re-runs on every status change — these must be no-ops.
    await useContentStore.getState().syncContent();
    await useContentStore.getState().syncContent();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("manual refresh (force)", () => {
  const failing = () => jest.fn(async () => ({ ok: false, status: 503 }));
  const stores = [
    {
      name: "content",
      state: () => useContentStore.getState(),
      sync: (opts?: { force?: boolean }) =>
        useContentStore.getState().syncContent(opts),
      synced: () => useContentStore.setState({ lastSyncAt: Date.now() }),
    },
    {
      name: "rates",
      state: () => useRatesStore.getState(),
      sync: (opts?: { force?: boolean }) =>
        useRatesStore.getState().syncRates(opts),
      synced: () => useRatesStore.setState({ lastSyncAt: Date.now() }),
    },
  ];

  beforeEach(() => {
    useSettingsStore.setState({ syncNetworkPolicy: "wifi_and_mobile" });
    useNetworkStore.setState({ isInternetReachable: true, type: "WIFI" });
  });

  test.each(stores)("$name: skips the failure backoff", async ({ sync }) => {
    const fetchMock = failing();
    global.fetch = fetchMock as never;
    await sync({ force: true });
    await sync(); // automatic: backs off
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await sync({ force: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test.each(stores)(
    "$name: skips the cooldown, and its failure is not hidden by it",
    async ({ state, sync, synced }) => {
      const fetchMock = failing();
      global.fetch = fetchMock as never;
      synced();
      await sync({ force: true });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(state().status).toBe("error");
      await sync(); // what the bootstrap does on the status change
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(state().status).toBe("error");
    }
  );

  test.each(stores)(
    "$name: never bypasses the sync policy or offline",
    async ({ state, sync }) => {
      const fetchMock = failing();
      global.fetch = fetchMock as never;
      useSettingsStore.setState({ syncNetworkPolicy: "off" });
      await sync({ force: true });
      useSettingsStore.setState({ syncNetworkPolicy: "wifi_only" });
      useNetworkStore.setState({ type: "CELLULAR" });
      await sync({ force: true });
      useNetworkStore.setState({ isInternetReachable: false, type: "WIFI" });
      await sync({ force: true });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(state().status).toBe("skipped");
    }
  );

  test.each(stores)(
    "$name: waits for a sync that is already running",
    async ({ state, sync }) => {
      let answer: (r: unknown) => void = () => undefined;
      const fetchMock = jest.fn(
        () =>
          new Promise((resolve) => {
            answer = resolve;
          })
      );
      global.fetch = fetchMock as never;
      const first = sync({ force: true });
      const second = sync({ force: true });
      answer({ ok: false, status: 503 });
      await second;
      expect(state().status).toBe("error");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await first;
    }
  );
});
