import { create } from "zustand";
import { persist } from "zustand/middleware";

import { canSyncOnNetwork, useNetworkStore } from "@/store/useNetworkStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import type { ContentItem } from "@/types/content";
import { captureAnalyticsEvent } from "@/utils/analytics";
import {
  fetchContentFeed,
  hasContentSyncEndpoint,
  isContentItem,
} from "@/utils/contentSync";
import { sanitizeErrorText } from "@/utils/errorLogging";
import { fileStorage } from "@/utils/fileStorage";
import {
  enablePersistRecovery,
  safePersistOptions,
} from "@/utils/persistStorage";

const CONTENT_SYNC_MIN_INTERVAL_MS = 30 * 60 * 1000;
/** After a failure, wait before retrying — the bootstrap effect re-runs on every status change. */
const RETRY_AFTER_FAILURE_MS = 5 * 60 * 1000;
let lastFailureAt = 0;
/** The running sync, so a manual refresh can wait for it instead of doubling it. */
let inFlight: Promise<void> | null = null;

type ContentSyncStatus = "idle" | "syncing" | "success" | "error" | "skipped";

interface ContentState {
  clearSyncedContent: () => void;
  /** ETag of the last feed response (conditional requests). */
  etag: string | null;
  items: ContentItem[] | null;
  lastError: string | null;
  /** Last-Modified of the last feed response (conditional requests). */
  lastModified: string | null;
  lastSyncAt: number | null;
  status: ContentSyncStatus;
  /**
   * `force` (manual refresh) ignores the cooldown and the failure backoff —
   * never the Online Sync policy — and waits for a sync already running.
   */
  syncContent: (opts?: { force?: boolean }) => Promise<void>;
  version: string | null;
}

export const useContentStore = create<ContentState>()(
  persist(
    (set, get) => ({
      clearSyncedContent: () =>
        set({
          etag: null,
          items: null,
          lastError: null,
          lastModified: null,
          lastSyncAt: null,
          status: "idle",
          version: null,
        }),
      etag: null,
      items: null,
      lastError: null,
      lastModified: null,
      lastSyncAt: null,
      status: "idle",
      syncContent: async (opts) => {
        // Before hydration lastSyncAt / version / ETag are still null and the
        // sync policy is the default: syncing now would ignore the cooldown,
        // re-download the whole feed and could break a user's "off" choice.
        // The bootstrap retries once both stores have loaded.
        if (!syncInputsHydrated()) {
          return;
        }
        const state = get();
        if (state.status === "syncing") {
          if (opts?.force) {
            await inFlight;
          }
          return;
        }
        const networkState = useNetworkStore.getState();
        const { syncNetworkPolicy } = useSettingsStore.getState();

        if (!canSyncNow(networkState, syncNetworkPolicy)) {
          set({ lastError: null, status: "skipped" });
          return;
        }

        if (!opts?.force) {
          const cooling = isCoolingDown(state.lastSyncAt);
          // A failed manual refresh stays visible: the bootstrap calls this
          // right after every status change.
          if (cooling && state.status !== "error") {
            set({ lastError: null, status: "skipped" });
          }
          if (cooling || Date.now() - lastFailureAt < RETRY_AFTER_FAILURE_MS) {
            return;
          }
        }

        set({ lastError: null, status: "syncing" });
        captureAnalyticsEvent("content_sync_start", {
          current_version: state.version,
          sync_network_policy: syncNetworkPolicy,
        });

        inFlight = runContentSync(state, set);
        await inFlight;
      },
      version: null,
    }),
    safePersistOptions(() => fileStorage, {
      // A hand-edited / older-format file must not crash consumers: keep
      // only valid articles; a non-array means "no synced feed".
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<ContentState>;
        return {
          ...current,
          ...stored,
          items:
            "items" in stored ? sanitizeItems(stored.items) : current.items,
        };
      },
      name: "content_sync",
      partialize: (state) => ({
        etag: state.etag,
        items: state.items,
        lastModified: state.lastModified,
        lastSyncAt: state.lastSyncAt,
        version: state.version,
      }),
      // The feed can grow past what Android AsyncStorage can hold — keep it
      // in a file (fileStorage, chosen above).
    })
  )
);
enablePersistRecovery(useContentStore);

/** One feed request; never rejects — the outcome ends up in `status`. */
async function runContentSync(
  state: ContentState,
  set: (patch: Partial<ContentState>) => void
) {
  try {
    // Validators only while a synced feed is cached: a 304 means "keep
    // what you have", which needs something to keep.
    const outcome = await fetchContentFeed(
      state.version,
      state.version === null
        ? null
        : { etag: state.etag, lastModified: state.lastModified }
    );
    const { result, validators } = outcome;

    if (!result) {
      set({
        etag: validators.etag,
        lastError: null,
        lastModified: validators.lastModified,
        lastSyncAt: Date.now(),
        status: "success",
      });
      captureAnalyticsEvent("content_sync_success", {
        changed: false,
        content_version: state.version,
        not_modified: outcome.notModified,
      });
      return;
    }

    set({
      etag: validators.etag,
      items: result.items,
      lastError: null,
      lastModified: validators.lastModified,
      lastSyncAt: Date.now(),
      status: "success",
      version: result.version,
    });
    captureAnalyticsEvent("content_sync_success", {
      changed: true,
      content_version: result.version,
      item_count: result.items.length,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown content sync error";
    lastFailureAt = Date.now();
    set({ lastError: message, status: "error" });
    captureAnalyticsEvent("content_sync_failed", {
      error_name: error instanceof Error ? error.name : "unknown",
      reason: sanitizeErrorText(message),
    });
  }
}

function sanitizeItems(items: unknown): ContentItem[] | null {
  return Array.isArray(items) ? items.filter(isContentItem) : null;
}

/** Cooldown timestamps and the sync policy are only real once both stores loaded. */
function syncInputsHydrated() {
  return (
    useContentStore.persist.hasHydrated() &&
    useSettingsStore.persist.hasHydrated()
  );
}

function canSyncNow(
  networkState: Parameters<typeof canSyncOnNetwork>[0],
  policy: Parameters<typeof canSyncOnNetwork>[1]
) {
  return hasContentSyncEndpoint() && canSyncOnNetwork(networkState, policy);
}

function isCoolingDown(lastSyncAt: number | null) {
  return (
    lastSyncAt !== null &&
    Date.now() - lastSyncAt < CONTENT_SYNC_MIN_INTERVAL_MS
  );
}
