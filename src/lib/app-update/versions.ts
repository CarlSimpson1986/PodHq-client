// Pure version rules for the "Update available" banner (2026-12-19), so
// they can be tested away from a phone.

export type AppPlatform = "ios" | "android";

export const STORE_URLS: Record<AppPlatform, string> = {
  ios: "https://apps.apple.com/gb/app/id6810601316",
  android: "https://play.google.com/store/apps/details?id=uk.co.myfitpod.app",
};

/**
 * What to assume for an installed app too old to report its own version
 * (no App plugin): iPhone 1.0, and anything on Android before 1.1.0.
 */
export const VERSION_BEFORE_REPORTING = "1.0";

const VERSION_PATTERN = /^\d+(\.\d+){0,3}$/;

export function isVersion(value: string): boolean {
  return VERSION_PATTERN.test(value);
}

/** Negative when a is older than b. "1.2" and "1.2.0" are the same version. */
export function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** False whenever either version can't be read: never nag on a guess. */
export function isOutdated(installed: string, latest: string | null): boolean {
  if (!latest || !isVersion(installed) || !isVersion(latest)) return false;
  return compareVersions(installed, latest) < 0;
}

export function newestVersion(versions: string[]): string | null {
  return versions.filter(isVersion).sort(compareVersions).at(-1) ?? null;
}
