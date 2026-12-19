import { checkItsYou, phoneHasScreenLock, recordUnlocked } from "./native";

export type AppLockResult = { status: "ok" } | { status: "cancelled" } | { status: "error"; message: string };

const FAILED = "Something went wrong. Try again.";

/**
 * Turns the app lock on or off for this phone. Both directions need the
 * phone check, so someone holding an unlocked phone can't simply turn it
 * off. Used by Profile's switch and by the question on Home.
 */
export async function setAppLock(enabled: boolean): Promise<AppLockResult> {
  try {
    if (await phoneHasScreenLock()) {
      const result = await checkItsYou(enabled ? "Turn on app lock" : "Turn off app lock");
      if (result === "cancelled") return { status: "cancelled" };
      if (result === "failed") return { status: "error", message: "That didn't work. Try again." };
    } else if (enabled) {
      return { status: "error", message: "Set up a screen lock in your phone's settings first, then come back." };
    }
    const res = await fetch("/api/app-lock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    const body = await res.json();
    if (body.status !== "ok") return { status: "error", message: body.message ?? FAILED };
    // Before a refresh mounts the gate, or it would ask again at once.
    if (enabled) recordUnlocked();
    return { status: "ok" };
  } catch {
    return { status: "error", message: FAILED };
  }
}
