import {
  createDownloadResumable,
  deleteAsync,
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  moveAsync,
  readDirectoryAsync,
} from "expo-file-system/legacy";

import {
  getBundledContentItems,
  mergeContentItems,
} from "@/hooks/useContentItems";
import { useContentStore } from "@/store/useContentStore";
import { cachedImageUri, useImageCacheStore } from "@/store/useImageCacheStore";
import { canSyncOnNetwork, useNetworkStore } from "@/store/useNetworkStore";
import { useSettingsStore } from "@/store/useSettingsStore";

const IMAGE_DIR = `${documentDirectory}article_images/`;

/** Article hero images are a few hundred KB; anything far larger is not one. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const HTTPS_URL_RE = /^https:\/\/[^\s/?#@]+(?:[/?#]\S*)?$/i;
const IMAGE_EXTENSIONS = new Set(["avif", "gif", "jpeg", "jpg", "png", "webp"]);
const EXTENSION_RE = /\.([a-z0-9]{2,5})$/i;
const QUERY_OR_HASH_RE = /[?#].*$/;

/** Only plain https URLs (no other schemes, no `user@host` credentials). */
export function isAllowedImageUrl(url: unknown): url is string {
  return typeof url === "string" && HTTPS_URL_RE.test(url);
}

/** 64-bit FNV-1a (two 32-bit lanes) as 16 hex chars — stable across runs. */
export function hashUrl(url: string): string {
  let a = 0x81_1c_9d_c5;
  let b = 0x01_00_01_93;
  for (let i = 0; i < url.length; i += 1) {
    const code = url.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01_00_01_93);
    b = Math.imul(b ^ code, 0x01_00_01_b3) + i;
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return `${hex(a)}${hex(b)}`;
}

/** File name = hash of the full URL (no collisions from shared suffixes) + known image extension. */
export function imageFilenameForUrl(url: string): string {
  const path = url.replace(QUERY_OR_HASH_RE, "");
  const ext = EXTENSION_RE.exec(path)?.[1]?.toLowerCase();
  return ext && IMAGE_EXTENSIONS.has(ext)
    ? `${hashUrl(url)}.${ext}`
    : hashUrl(url);
}

async function ensureImageDir() {
  const info = await getInfoAsync(IMAGE_DIR);
  if (!info.exists) {
    await makeDirectoryAsync(IMAGE_DIR, { intermediates: true });
  }
}

function headerValue(headers: Record<string, string>, name: string) {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : undefined;
}

/** Stop a transfer that delivers nothing for this long. */
export const IMAGE_STALL_TIMEOUT_MS = 30_000;
/** Downloads go here first; only a complete, checked file gets the final name. */
const PART_SUFFIX = ".part";

/** `rejected`: the server answered, but not with a usable image. */
type DownloadOutcome = { uri: string } | "rejected" | "unreachable";

/** Full body received? Unknown (no / re-encoded length) counts as yes. */
function hasExpectedLength(headers: Record<string, string>, size: number) {
  if (headerValue(headers, "content-encoding")) {
    return true;
  }
  const expected = Number(headerValue(headers, "content-length"));
  return !(expected > 0) || expected === size;
}

async function isUsableDownload(
  result: { headers: Record<string, string>; status: number },
  partUri: string
) {
  const contentType = headerValue(result.headers, "content-type") ?? "";
  if (
    result.status !== 200 ||
    // A captive portal answers with an HTML page — never cache that as an image.
    !(contentType === "" || contentType.toLowerCase().startsWith("image/"))
  ) {
    return false;
  }
  const saved = await getInfoAsync(partUri);
  return (
    saved.exists &&
    saved.size > 0 &&
    saved.size <= MAX_IMAGE_BYTES &&
    hasExpectedLength(result.headers, saved.size)
  );
}

async function fetchImage(url: string): Promise<DownloadOutcome> {
  await ensureImageDir();
  // An existing file under the final name is replaced, not trusted: callers
  // only get here when it is not in the cache list, and versions before the
  // `.part` step could leave a truncated file there.
  const localUri = `${IMAGE_DIR}${imageFilenameForUrl(url)}`;
  const partUri = `${localUri}${PART_SUFFIX}`;

  let tooLarge = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectStalled: (error: Error) => void = () => undefined;
  const stalled = new Promise<never>((_, reject) => {
    rejectStalled = reject;
  });
  const cancel = () => {
    // biome-ignore lint/complexity/noVoid: stop the transfer; its result is discarded
    void task.cancelAsync().catch(() => undefined);
  };
  const armStallTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      cancel();
      rejectStalled(new Error("Image download stalled"));
    }, IMAGE_STALL_TIMEOUT_MS);
  };
  const task = createDownloadResumable(url, partUri, {}, (progress) => {
    if (tooLarge) {
      return;
    }
    armStallTimer();
    if (
      progress.totalBytesExpectedToWrite > MAX_IMAGE_BYTES ||
      progress.totalBytesWritten > MAX_IMAGE_BYTES
    ) {
      tooLarge = true;
      cancel();
    }
  });

  try {
    armStallTimer();
    const result = await Promise.race([task.downloadAsync(), stalled]);
    clearTimeout(timer);
    if (result && !tooLarge && (await isUsableDownload(result, partUri))) {
      await moveAsync({ from: partUri, to: localUri });
      return { uri: localUri };
    }
    await deleteAsync(partUri, { idempotent: true });
    return "rejected";
  } catch {
    await deleteAsync(partUri, { idempotent: true });
    return tooLarge ? "rejected" : "unreachable";
  } finally {
    clearTimeout(timer);
  }
}

/** Downloads one image; its local URI, or null when that failed. */
export async function downloadImage(url: string): Promise<string | null> {
  if (!isAllowedImageUrl(url)) {
    return null;
  }
  const outcome = await fetchImage(url);
  return typeof outcome === "string" ? null : outcome.uri;
}

/* ------------------------------------------------ all article images */

export interface ArticleImageCounts {
  cached: number;
  total: number;
}

/** Failed images are left alone this long before an automatic retry. */
export const IMAGE_RETRY_AFTER_FAILURE_MS = 5 * 60 * 1000;
/** This many unanswered downloads in a row = no real connection; stop trying. */
const MAX_UNREACHABLE_IN_A_ROW = 3;

/** URLs that failed since the last retry — skipped by automatic runs. */
const failedUrls = new Set<string>();
let lastFailureAt = 0;
let inFlight: Promise<void> | null = null;
let partFilesCleaned = false;

/** Distinct downloadable hero images of `items`. */
export function articleImageUrls(
  items: readonly { image?: string }[]
): string[] {
  return [
    ...new Set(items.map((item) => item.image).filter(isAllowedImageUrl)),
  ];
}

function currentItems() {
  return mergeContentItems(
    getBundledContentItems(),
    useContentStore.getState().items
  );
}

/** A cache entry counts only while its file still exists (iOS can purge, updates move containers). */
async function isCachedOnDisk(fileName: string | undefined) {
  const uri = fileName ? cachedImageUri(fileName) : null;
  if (!uri) {
    return false;
  }
  try {
    return (await getInfoAsync(uri)).exists;
  } catch {
    return false;
  }
}

/** How many article images are really on the device (checks the files). */
export async function getArticleImageCounts(
  items: readonly { image?: string }[] = currentItems(),
  cache: Record<string, string> = useImageCacheStore.getState().cache
): Promise<ArticleImageCounts> {
  const urls = articleImageUrls(items);
  const onDisk = await Promise.all(
    urls.map((url) => isCachedOnDisk(cache[url]))
  );
  return { cached: onDisk.filter(Boolean).length, total: urls.length };
}

/** Removes downloads an app kill interrupted. Only before any download runs. */
async function deletePartFiles() {
  if (partFilesCleaned) {
    return;
  }
  partFilesCleaned = true;
  try {
    const names = await readDirectoryAsync(IMAGE_DIR);
    await Promise.all(
      names
        .filter((name) => name.endsWith(PART_SUFFIX))
        .map((name) => deleteAsync(`${IMAGE_DIR}${name}`, { idempotent: true }))
    );
  } catch {
    // No image folder yet; a leftover is harmless (never read, overwritten).
  }
}

function imageSyncAllowed() {
  return (
    useImageCacheStore.persist.hasHydrated() &&
    useSettingsStore.persist.hasHydrated() &&
    canSyncOnNetwork(
      useNetworkStore.getState(),
      useSettingsStore.getState().syncNetworkPolicy
    )
  );
}

/** Downloads one image into the cache unless its file is already there. */
async function cacheImage(url: string): Promise<DownloadOutcome | "cached"> {
  const { cache, setCached, setStatus } = useImageCacheStore.getState();
  if (await isCachedOnDisk(cache[url])) {
    return "cached";
  }
  setStatus("syncing");
  try {
    const outcome = await fetchImage(url);
    if (typeof outcome !== "string") {
      setCached(url, outcome.uri);
    }
    return outcome;
  } catch {
    return "unreachable";
  }
}

async function runImageSync() {
  await deletePartFiles();
  const done = new Set<string>();
  let unreachable = 0;
  let { items } = useContentStore.getState();
  let urls = articleImageUrls(currentItems());
  // One at a time: gentle on the network / disk. The network, the policy and
  // the article list are re-read before every image, so a run stops when it
  // must and picks up images of a feed that arrived meanwhile.
  while (imageSyncAllowed() && unreachable < MAX_UNREACHABLE_IN_A_ROW) {
    const { items: latest } = useContentStore.getState();
    if (latest !== items) {
      items = latest;
      urls = articleImageUrls(currentItems());
    }
    const url = urls.find((u) => !(done.has(u) || failedUrls.has(u)));
    if (!url) {
      break;
    }
    // biome-ignore lint/performance/noAwaitInLoops: sequential on purpose
    const outcome = await cacheImage(url);
    if (outcome === "rejected" || outcome === "unreachable") {
      failedUrls.add(url);
      lastFailureAt = Date.now();
      unreachable = outcome === "unreachable" ? unreachable + 1 : 0;
    } else {
      done.add(url);
      unreachable = 0;
    }
  }
  useImageCacheStore
    .getState()
    .setStatus(urls.some((u) => failedUrls.has(u)) ? "error" : "success");
}

/**
 * Downloads every missing article image, if the Online Sync policy allows it
 * now. A call during a running download waits for that one. `retryFailed`:
 * `"now"` (the user asked) or `"after-backoff"` (automatic) also retries
 * images that failed earlier. Returns what is stored afterwards.
 */
export async function syncArticleImages(
  opts: { retryFailed?: "now" | "after-backoff" } = {}
): Promise<ArticleImageCounts> {
  if (imageSyncAllowed()) {
    if (
      opts.retryFailed === "now" ||
      (opts.retryFailed === "after-backoff" &&
        Date.now() - lastFailureAt >= IMAGE_RETRY_AFTER_FAILURE_MS)
    ) {
      failedUrls.clear();
    }
    inFlight ??= runImageSync().finally(() => {
      inFlight = null;
    });
    await inFlight;
  }
  return getArticleImageCounts();
}
