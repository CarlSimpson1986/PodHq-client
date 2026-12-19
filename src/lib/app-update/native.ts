import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { AppUpdate, AppUpdateAvailability } from "@capawesome/capacitor-app-update";
import { isOutdated, VERSION_BEFORE_REPORTING, type AppPlatform } from "./versions";

export interface AvailableUpdate {
  platform: AppPlatform;
  /** Identifies this release, so "Not now" only hides this one. */
  key: string;
}

function nativePlatform(): AppPlatform | null {
  if (!Capacitor.isNativePlatform()) return null;
  const platform = Capacitor.getPlatform();
  return platform === "ios" || platform === "android" ? platform : null;
}

async function installedVersion(): Promise<string> {
  if (!Capacitor.isPluginAvailable("App")) return VERSION_BEFORE_REPORTING;
  return (await App.getInfo()).version;
}

/**
 * Whether the store has a newer version than this phone, or null. Android
 * from 1.3.0 asks Google Play itself. Everything else compares its version
 * with the live one from our server: Apple's public listing for iPhone,
 * the last version announced in podHQ for older Android installs.
 */
export async function findUpdate(): Promise<AvailableUpdate | null> {
  const platform = nativePlatform();
  if (!platform) return null;

  if (platform === "android" && Capacitor.isPluginAvailable("AppUpdate")) {
    const info = await AppUpdate.getAppUpdateInfo();
    return info.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE
      ? { platform, key: `play-${info.availableVersionCode ?? "unknown"}` }
      : null;
  }

  const [installed, res] = await Promise.all([installedVersion(), fetch(`/api/app-version?platform=${platform}`)]);
  if (!res.ok) return null;
  const body: { latestVersion?: string | null } = await res.json();
  const latest = body.latestVersion ?? null;
  return isOutdated(installed, latest) ? { platform, key: `${platform}-${latest}` } : null;
}
