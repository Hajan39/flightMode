import { useEffect, useRef } from "react";
import { AppState } from "react-native";

import { useContentStore } from "@/store/useContentStore";
import { canSyncOnNetwork, useNetworkStore } from "@/store/useNetworkStore";
import { isKidsModeOn, useSettingsStore } from "@/store/useSettingsStore";
import { usePersistHydrated } from "@/utils/hydration";

/**
 * Runs `retry` whenever the app comes to the foreground: with a stable
 * connection nothing else would re-attempt a failed sync. No timers; request
 * storms are prevented by the cooldown / failure backoff inside each sync.
 * Kids mode adds no network activity here.
 */
export function useForegroundRetry(retry: () => void) {
  const latest = useRef(retry);
  useEffect(() => {
    latest.current = retry;
  }, [retry]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active" && !isKidsModeOn()) {
        latest.current();
      }
    });
    return () => subscription.remove();
  }, []);
}

export default function ContentSyncBootstrap() {
  const networkType = useNetworkStore((state) => state.type);
  const isInternetReachable = useNetworkStore(
    (state) => state.isInternetReachable
  );
  const _checkedAt = useNetworkStore((state) => state.checkedAt);
  const syncNetworkPolicy = useSettingsStore(
    (state) => state.syncNetworkPolicy
  );
  const status = useContentStore((state) => state.status);
  const syncContent = useContentStore((state) => state.syncContent);
  // Cooldown / ETag (content store) and the sync policy (settings) must be
  // the persisted values: the 2.5 MB feed file can take a while to load.
  const ready = usePersistHydrated(useContentStore, useSettingsStore);

  useForegroundRetry(() => {
    // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
    void syncContent();
  });

  useEffect(() => {
    if (
      !(
        ready &&
        canSyncOnNetwork(
          { isInternetReachable, type: networkType },
          syncNetworkPolicy
        )
      ) ||
      status === "syncing"
    ) {
      return;
    }

    // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
    void syncContent();
  }, [
    ready,
    networkType,
    isInternetReachable,
    syncNetworkPolicy,
    status,
    syncContent,
  ]);

  return null;
}
