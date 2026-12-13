"use client";

import { useEffect } from "react";

// Registers sw.js on every page load so the offline/flaky-signal cache (see
// public/sw.js) is active from a member's first visit, not only once they
// opt into push notifications (subscribeToPush also calls register() — the
// browser treats a second registration of the same script URL as a no-op
// against the existing one, so there's no conflict between the two).
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Dev server chunk names aren't content-hashed, so sw.js's cache-first
    // rule for /_next/static would keep serving old code after an edit
    // (2026-12-13, hit while click-testing). Production names are hashed,
    // so this only matters locally: skip it, and clear any worker a
    // previous dev run left behind.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
        .catch(() => {});
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  return null;
}
