import { useEffect } from "react";

import { useForegroundRetry } from "@/components/ContentSyncBootstrap";
import { useContentItems } from "@/hooks/useContentItems";
import { useImageCacheStore } from "@/store/useImageCacheStore";
import { canSyncOnNetwork, useNetworkStore } from "@/store/useNetworkStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { usePersistHydrated } from "@/utils/hydration";
import { articleImageUrls, syncArticleImages } from "@/utils/imageSync";

/** Caches article images for offline reading (loop in `utils/imageSync.ts`). */
export default function ImageSyncBootstrap() {
  const items = useContentItems();
  const networkType = useNetworkStore((s) => s.type);
  const isInternetReachable = useNetworkStore((s) => s.isInternetReachable);
  const syncNetworkPolicy = useSettingsStore((s) => s.syncNetworkPolicy);
  // The sync policy and the cache must be the persisted ones, not defaults.
  const ready = usePersistHydrated(useSettingsStore, useImageCacheStore);

  // Images that failed earlier get another try (at most every 5 minutes).
  useForegroundRetry(() => {
    // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
    void syncArticleImages({ retryFailed: "after-backoff" });
  });

  useEffect(() => {
    if (
      ready &&
      articleImageUrls(items).length > 0 &&
      canSyncOnNetwork(
        { isInternetReachable, type: networkType },
        syncNetworkPolicy
      )
    ) {
      // biome-ignore lint/complexity/noVoid: intentional fire-and-forget
      void syncArticleImages();
    }
  }, [ready, items, networkType, isInternetReachable, syncNetworkPolicy]);

  return null;
}
