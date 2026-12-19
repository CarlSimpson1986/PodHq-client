"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { checkItsYou, isAppLockSupported, phoneHasScreenLock, recordUnlocked } from "@/lib/app-lock/native";

const NOOP_SUBSCRIBE = () => () => {};

// Profile's on/off switch for the app lock. Only shows in app versions
// that have it. Both directions need the phone check, so someone holding
// an unlocked phone can't simply turn it off.
export function AppLockCard({ initialEnabled }: { initialEnabled: boolean }) {
  const router = useRouter();
  const supported = useSyncExternalStore(NOOP_SUBSCRIBE, isAppLockSupported, () => false);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!supported) return null;

  async function toggle() {
    const next = !enabled;
    setSaving(true);
    setError(null);
    try {
      if (await phoneHasScreenLock()) {
        const result = await checkItsYou(next ? "Turn on app lock" : "Turn off app lock");
        if (result === "cancelled") return;
        if (result === "failed") {
          setError("That didn't work. Try again.");
          return;
        }
      } else if (next) {
        setError("Set up a screen lock in your phone's settings first, then come back.");
        return;
      }
      const res = await fetch("/api/app-lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const body = await res.json();
      if (body.status !== "ok") {
        setError(body.message ?? "Something went wrong. Try again.");
        return;
      }
      // Before the refresh mounts the gate, or it would ask again at once.
      if (next) recordUnlocked();
      setEnabled(next);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Security</h2>
      <div className="card-light p-4">
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <p id="app-lock-label" className="text-sm font-semibold">
              App lock
            </p>
            <p className="mt-1 text-sm text-card-light-muted">
              Ask for your face, fingerprint or phone PIN when you open the app, and after 5 minutes away.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-labelledby="app-lock-label"
            onClick={toggle}
            disabled={saving}
            className={`relative h-7 w-12 shrink-0 rounded-full border border-card-light-foreground transition-colors disabled:opacity-50 ${
              enabled ? "bg-card-light-foreground" : "bg-transparent"
            }`}
          >
            <span
              className={`absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-transform ${
                enabled ? "translate-x-5 bg-white" : "bg-card-light-foreground"
              }`}
            />
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
