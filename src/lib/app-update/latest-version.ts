import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isVersion, newestVersion, type AppPlatform } from "./versions";

const APPLE_LOOKUP_URL = "https://itunes.apple.com/lookup?bundleId=uk.co.myfitpod.app&country=gb";
const APPLE_CACHE_SECONDS = 60 * 60;

/** Apple's public listing. Nothing about the member is sent. */
async function latestIosVersion(): Promise<string | null> {
  const res = await fetch(APPLE_LOOKUP_URL, {
    next: { revalidate: APPLE_CACHE_SECONDS },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Apple lookup returned ${res.status}`);
  const body: { results?: { version?: string }[] } = await res.json();
  const version = body.results?.[0]?.version;
  return version && isVersion(version) ? version : null;
}

/** Google has no public equivalent, so this is the last version announced in podHQ Admin. */
async function latestAndroidVersion(): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from("app_update_notices")
    .select("version")
    .eq("platform", "android")
    .order("id", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return newestVersion((data ?? []).map((row: { version: string }) => row.version));
}

export function getLatestVersion(platform: AppPlatform): Promise<string | null> {
  return platform === "ios" ? latestIosVersion() : latestAndroidVersion();
}
