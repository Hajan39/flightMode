// Registers the offline service worker and tells the person when the app is
// stored on the device. Added to every exported page by build-web-app.mjs.
const IOS = /iPhone|iPad|iPod/;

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
  };

  let box = null;
  let timer = 0;
  const show = (text, ms) => {
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("role", "status");
      box.style.cssText =
        "position:fixed;left:16px;right:16px;top:calc(64px + env(safe-area-inset-top));z-index:9999;margin:auto;max-width:420px;padding:12px 16px;border-radius:12px;background:#11181c;color:#fff;font:15px/1.4 system-ui,sans-serif;text-align:center;pointer-events:none";
      document.body.append(box);
    }
    box.textContent = text;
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
      const worker = registration.installing;
      if (registration.active || !worker) {
        return;
      }
      setTimeout(() => {
        if (worker.state === "installing") {
          show(TEXT.loading);
        }
      }, 1500);
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated") {
          show(TEXT.ready, 6000);
        } else if (worker.state === "redundant") {
          show(TEXT.failed, 10_000);
        }
      });
    } catch {
      show(TEXT.failed, 10_000);
    }
  });
})();
