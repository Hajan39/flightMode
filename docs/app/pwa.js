// Registers the offline service worker and tells the person when the app is
// stored on the device. Added to every exported page by build-web-app.mjs.
const IOS = /iPhone|iPad|iPod/;
/** Look for a new version at most this often when the app is reopened. */
const CHECK_EVERY_MS = 60_000;

// Shown in Settings, so people can tell which version they have.
globalThis.flightModeWebBuild = "2026-12-28T21:18";

(() => {
  if (!("serviceWorker" in navigator)) {
    return;
  }
  const cs = navigator.language.startsWith("cs");
  const isIOS = IOS.test(navigator.userAgent);
  const standalone =
    navigator.standalone === true ||
    matchMedia("(display-mode: standalone)").matches;
  const TEXT = {
    failed: cs
      ? "Stažení pro offline se nepovedlo. Otevři aplikaci znovu na Wi-Fi."
      : "The offline download failed. Open the app again on Wi-Fi.",
    install: cs
      ? "Klepni na Sdílet → Přidat na plochu a pak aplikaci otevři z plochy."
      : "Tap Share → Add to Home Screen, then open the app from there.",
    loading: cs
      ? "Stahuji aplikaci pro offline použití (asi 20 MB)…"
      : "Downloading the app for offline use (about 20 MB)…",
    ready: cs
      ? "Hotovo. Aplikace teď funguje i bez internetu."
      : "Done. The app now works without internet.",
    update: cs
      ? "Je tu nová verze. Klepni sem a načte se."
      : "A new version is ready. Tap here to load it.",
  };

  let box = null;
  let timer = 0;
  const show = (text, ms, onTap) => {
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("role", "status");
      box.style.cssText =
        "position:fixed;left:16px;right:16px;top:calc(64px + env(safe-area-inset-top));z-index:9999;margin:auto;max-width:420px;padding:12px 16px;border-radius:12px;background:#11181c;color:#fff;font:15px/1.4 system-ui,sans-serif;text-align:center;pointer-events:none";
      document.body.append(box);
    }
    box.textContent = text;
    box.style.pointerEvents = onTap ? "auto" : "none";
    box.style.cursor = onTap ? "pointer" : "";
    box.onclick = onTap ?? null;
    clearTimeout(timer);
    if (ms) {
      timer = setTimeout(() => {
        box.remove();
        box = null;
      }, ms);
    }
  };

  addEventListener("load", async () => {
    // iOS keeps separate storage for the Home Screen app, so downloading in
    // the Safari tab would not help: show how to install instead.
    if (isIOS && !standalone) {
      setTimeout(() => show(TEXT.install, 12_000), 1500);
      return;
    }
    try {
      const registration =
        await navigator.serviceWorker.register("/flightMode/app/sw.js");
      navigator.storage?.persist?.();
      let ready = false;
      const offerUpdate = () =>
        show(TEXT.update, 15_000, () => location.reload());
      const watch = (worker, first) => {
        if (!worker) {
          return;
        }
        if (first) {
          setTimeout(() => {
            if (worker.state === "installing") {
              show(TEXT.loading);
            }
          }, 1500);
        }
        worker.addEventListener("statechange", () => {
          if (worker.state === "activated") {
            if (first) {
              show(TEXT.ready, 6000);
            } else {
              ready = true;
              offerUpdate();
            }
          } else if (first && worker.state === "redundant") {
            show(TEXT.failed, 10_000);
          }
        });
      };
      watch(registration.installing, !registration.active);
      registration.addEventListener("updatefound", () =>
        watch(registration.installing, !registration.active)
      );

      // iOS wakes the app from memory without loading the page again, so look
      // for a new version whenever the app comes back.
      let checkedAt = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible") {
          return;
        }
        if (ready) {
          offerUpdate();
        } else if (Date.now() - checkedAt > CHECK_EVERY_MS) {
          checkedAt = Date.now();
          registration.update().catch(() => undefined); // offline
        }
      });
    } catch {
      show(TEXT.failed, 10_000);
    }
  });
})();
