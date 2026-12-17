"use client";

import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";

// Starting the Fitbit / Pixel Watch (Google Health API) connection, the
// standard way for phone apps (2026-12-17): Google's sign-in opens in an
// in-app browser panel (Chrome Custom Tab on Android, Safari view on
// iPhone), and the callback sends the member back with a myfitpod:// link
// that NativeLinkHandler picks up. Google refuses sign-in inside the
// app's own web view, which is why it can't just load in place.
//
// App versions built before the Browser plugin was added (Android 1.0.9
// and older) fall back to the old full-browser flow, since the app's
// screens come from the live site and reach old installs too.

export const FITBIT_CONNECT_PATH = "/api/wearables/fitbit/connect";

export function canUseInAppSignIn(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Browser") && Capacitor.isPluginAvailable("App");
}

/** Returns an error message to show, or null once the sign-in panel is open. */
export async function startFitbitConnect(): Promise<string | null> {
  if (!canUseInAppSignIn()) {
    window.location.assign(FITBIT_CONNECT_PATH);
    return null;
  }
  try {
    const res = await fetch(`${FITBIT_CONNECT_PATH}?app=1`, { cache: "no-store" });
    const body: { status: string; url?: string; message?: string } = await res.json();
    if (body.status !== "ok" || !body.url) return body.message ?? "Couldn't start the Fitbit sign-in. Try again.";
    await Browser.open({ url: body.url, presentationStyle: "popover" });
    return null;
  } catch {
    return "Couldn't start the Fitbit sign-in. Try again.";
  }
}
