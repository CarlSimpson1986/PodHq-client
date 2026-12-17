"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { App, type URLOpenListenerEvent } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { appPathFromLink } from "@/lib/native-links";

// Handles myfitpod:// links that bring the member back into the app
// (2026-12-17), registered in AndroidManifest.xml and Info.plist. First
// use: after the Fitbit / Google Health sign-in, the callback page opens
// myfitpod://health?fitbit=connected, so this closes the sign-in panel
// and opens Health. Mounted once at the root layout; does nothing outside
// the app or on app versions without the App plugin.

export function NativeLinkHandler() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("App")) return;

    const handle = App.addListener("appUrlOpen", (event: URLOpenListenerEvent) => {
      const path = appPathFromLink(event.url);
      if (!path) return;
      if (Capacitor.isPluginAvailable("Browser")) {
        Browser.close().catch(() => {
          // Already closed (Android closes the panel itself when it hands over).
        });
      }
      router.push(path);
      router.refresh();
    });

    return () => {
      handle.then((h) => h.remove());
    };
  }, [router]);

  return null;
}
