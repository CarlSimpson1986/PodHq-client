"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isAppLockSupported, phoneHasScreenLock } from "@/lib/app-lock/native";
import { setAppLock } from "@/lib/app-lock/switch";

const ANSWERED_KEY = "mfp.appLock.asked";

// Asks once on Home whether to turn the app lock on (Carl, 2026-12-19:
// other apps ask, rather than leaving a switch to be found in Profile).
// Only in app versions that have the lock, on a phone with a screen lock.
// "Not now" is remembered on this phone; the switch stays in Profile.
export function AppLockPrompt() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAppLockSupported() || window.localStorage.getItem(ANSWERED_KEY)) return;
    let cancelled = false;
    phoneHasScreenLock()
      .then((hasLock) => {
        if (!cancelled && hasLock) setShow(true);
      })
      // Nothing to offer if the phone can't say; Profile still has the switch.
      .catch((err: unknown) => console.warn("[app-lock] check failed", err));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!show) return null;

  function finish() {
    window.localStorage.setItem(ANSWERED_KEY, "1");
    setShow(false);
  }

  async function turnOn() {
    setSaving(true);
    setError(null);
    const result = await setAppLock(true);
    setSaving(false);
    if (result.status === "error") setError(result.message);
    if (result.status !== "ok") return;
    finish();
    router.refresh();
  }

  return (
    <section aria-label="App lock" className="card-light p-4">
      <p className="text-sm font-semibold">Use your fingerprint or face next time?</p>
      <p className="mt-1 text-sm text-card-light-muted">
        Keeps the app locked when you&apos;re away from it. Your phone&apos;s PIN works too. You can change this in Profile.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={turnOn}
          disabled={saving}
          className="rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Checking..." : "Turn on"}
        </button>
        <button
          type="button"
          onClick={finish}
          disabled={saving}
          className="px-3 py-2 text-sm font-medium text-card-light-muted disabled:opacity-50"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
