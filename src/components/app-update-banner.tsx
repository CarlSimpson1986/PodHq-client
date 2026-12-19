"use client";

import { useEffect, useState } from "react";
import { findUpdate, type AvailableUpdate } from "@/lib/app-update/native";
import { STORE_URLS } from "@/lib/app-update/versions";

const DISMISSED_KEY = "mfp.appUpdate.dismissed";

// "Update available" on Home (2026-12-19). Only ever shows inside the
// iPhone and Android apps, and only when the store has a newer version.
// "Not now" hides it until the next release.
export function AppUpdateBanner() {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);

  useEffect(() => {
    let cancelled = false;
    findUpdate()
      .then((found) => {
        if (cancelled || !found || window.localStorage.getItem(DISMISSED_KEY) === found.key) return;
        setUpdate(found);
      })
      // Nothing the member can act on: an app not installed from the store
      // (a test build) always fails Google Play's check.
      .catch((error: unknown) => console.warn("[app-update] check failed", error));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!update) return null;

  function dismiss(key: string) {
    window.localStorage.setItem(DISMISSED_KEY, key);
    setUpdate(null);
  }

  return (
    <section aria-label="App update" className="card-light p-4">
      <p className="text-sm font-semibold">Update available</p>
      <p className="mt-1 text-sm text-card-light-muted">There&apos;s a newer version of the My Fit Pod app.</p>
      <div className="mt-3 flex items-center gap-2">
        <a
          href={STORE_URLS[update.platform]}
          className="rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Update
        </a>
        <button
          type="button"
          onClick={() => dismiss(update.key)}
          className="px-3 py-2 text-sm font-medium text-card-light-muted"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
