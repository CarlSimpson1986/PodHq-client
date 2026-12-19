"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  INITIAL_BACKFILL_DAYS,
  connectHealthConnect,
  getRecentStepSourceIds,
  getStepsBySource,
  type StepSourceDay,
  isOnDeviceHealthSupported,
  openHealthConnectSettings,
  onDeviceHealthProvider,
  syncHealthConnect,
} from "@/lib/wearables/health-connect-client";
import type { WearableProvider } from "@/lib/data/wearables";
import { FITBIT_CONNECT_PATH, startFitbitConnect } from "@/lib/wearables/fitbit-connect-client";
import {
  PRIORITY_STEP,
  brandById,
  brandIsSharing,
  brandsForPlatform,
  storeName,
  type HealthPlatform,
  type WearableBrandOption,
} from "@/lib/wearables/wearable-setup-steps";

const NOOP_SUBSCRIBE = () => () => {};

// The watch brand the member picked, kept on this phone only (2026-12-15)
// so the Health tab can re-check that its app is still sharing steps.
const BRAND_STORAGE_KEY = "mfp.wearableBrand";

// Friendly names for the step sources Health Connect reports.
const SOURCE_LABELS: Record<string, string> = {
  "com.fitbit.FitbitMobile": "Google Health (Fitbit)",
  "com.google.android.apps.fitness": "Google Fit",
  "com.sec.android.app.shealth": "Samsung Health",
  "com.garmin.android.apps.connectmobile": "Garmin Connect",
  "com.ouraring.oura": "Oura",
};

function sourceLabel(sourceId: string, sourceName: string | null): string {
  return SOURCE_LABELS[sourceId] ?? sourceName ?? sourceId;
}

function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

type SharingCheck = { brand: WearableBrandOption; status: "checking" | "sharing" | "not_sharing" };

function readStoredBrand(): WearableBrandOption | null {
  try {
    return brandById(window.localStorage.getItem(BRAND_STORAGE_KEY));
  } catch {
    return null;
  }
}

function storeBrand(brand: WearableBrandOption) {
  try {
    window.localStorage.setItem(BRAND_STORAGE_KEY, brand.id);
  } catch {
    // Storage blocked: the check just won't run on the next open.
  }
}

const buttonClass =
  "w-full rounded-lg bg-card-light-foreground px-4 py-3 text-center text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50";
const secondaryButtonClass =
  "w-full rounded-lg border border-card-light-border px-4 py-3 text-center text-sm font-semibold transition-colors hover:bg-card-light-border/20 disabled:opacity-50";
const dangerButtonClass =
  "w-full rounded-lg border border-danger/50 px-4 py-3 text-center text-sm font-medium text-danger transition-colors hover:bg-danger/10 disabled:opacity-50";

const PROVIDER_LABEL: Record<WearableProvider, string> = {
  fitbit: "Fitbit (Google Health)",
  health_connect: "Health Connect",
  healthkit: "Apple Health",
};

// Redesigned 2026-08-28: per-metric current-value+trend now lives in its
// own card each (StepGauge, and HealthMetricCard for sleep/RHR/HRV) on
// the Health page below this one — showing the same four numbers again
// here was a flat, non-expandable duplicate of what those cards already
// do better. This card is connection status only now: connect/refresh/
// disconnect, plus when it last synced.
//
// On-device health (Health Connect on Android, HealthKit on iOS added
// 2026-09-09) added 2026-09-01 as a second option alongside Fitbit — only
// offered inside a native app (isOnDeviceHealthSupported), since it's a
// device-local API with no PWA/web equivalent. "Refresh" for it re-reads
// on-device data and re-POSTs rather than hitting the Fitbit refresh
// route (see health-connect-client.ts for why there's no server-side cron
// possible for this source).
export function WearableConnectionCard({
  connected,
  provider,
  lastSyncedDate,
  fitbitAvailable,
}: {
  connected: boolean;
  provider: WearableProvider | null;
  lastSyncedDate: string | null;
  /** Whether this login may start a Fitbit sign-in (fitbit-access.ts). */
  fitbitAvailable: boolean;
}) {
  const router = useRouter();
  const [disconnecting, setDisconnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // useSyncExternalStore, not a useState+useEffect pair — isOnDeviceHealthSupported()
  // reads Capacitor's browser-only globals, so the client's first render would
  // compute a real value against the server's stubbed `false`, a genuine
  // hydration mismatch (React error #418), not just the react-hooks/set-state-in-effect
  // lint's cascading-render concern. Same fix already proven for use-install-prompt.ts's
  // standalone/ios detection.
  const onDeviceHealthAvailable = useSyncExternalStore(NOOP_SUBSCRIBE, isOnDeviceHealthSupported, () => false);
  const onDeviceProvider = useSyncExternalStore(NOOP_SUBSCRIBE, onDeviceHealthProvider, () => null);
  const platform: HealthPlatform | null = onDeviceProvider === "health_connect" ? "android" : onDeviceProvider === "healthkit" ? "ios" : null;
  // Connect Fitbit (Google sign-in) removed 2026-12-15: Google Health,
  // Garmin, Samsung, Oura etc. all share through Health Connect / Apple
  // Health now, so members connect their watch through the phone instead.
  // Anyone already connected via Fitbit keeps Refresh/Disconnect below.
  const [setupStage, setSetupStage] = useState<"closed" | "pick" | "steps">("closed");
  const [chosenBrand, setChosenBrand] = useState<WearableBrandOption | null>(null);
  const [sharingCheck, setSharingCheck] = useState<SharingCheck | null>(null);
  const [stepSources, setStepSources] = useState<StepSourceDay[] | null>(null);
  const [stepSourcesError, setStepSourcesError] = useState(false);

  async function loadStepSources() {
    if (onDeviceHealthProvider() !== "health_connect") return;
    try {
      setStepSources(await getStepsBySource(3));
      setStepSourcesError(false);
    } catch {
      setStepSourcesError(true);
    }
  }

  // Android: does the picked brand's app appear on recent step records?
  // If only the phone does, the member's watch steps aren't reaching us.
  async function runSharingCheck(brand: WearableBrandOption) {
    if (onDeviceHealthProvider() !== "health_connect" || brand.androidPackages.length === 0) {
      setSharingCheck(null);
      return;
    }
    setSharingCheck({ brand, status: "checking" });
    try {
      const sourceIds = await getRecentStepSourceIds();
      setSharingCheck({ brand, status: brandIsSharing(brand, sourceIds) ? "sharing" : "not_sharing" });
    } catch {
      setSharingCheck(null);
    }
  }

  // Opportunistic sync on mount — the "app foreground" trigger mentioned
  // in health-connect-client.ts, since there's no background cron for
  // this source. Silent: a failure here just means today's numbers are a
  // day stale until the next open, not worth surfacing as an error the
  // member has to dismiss on every single page load.
  useEffect(() => {
    if (connected && (provider === "health_connect" || provider === "healthkit") && isOnDeviceHealthSupported()) {
      syncHealthConnect()
        .then(() => router.refresh())
        .catch(() => {})
        .then(() => {
          // After the sync, so the check sees the freshest records.
          void loadStepSources();
          const storedBrand = readStoredBrand();
          if (storedBrand) return runSharingCheck(storedBrand);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDisconnect() {
    setError(null);
    setDisconnecting(true);
    try {
      const res = await fetch("/api/wearables/fitbit/disconnect", { method: "POST" });
      const body = await res.json();
      if (body.status !== "ok") {
        setError(body.message ?? "Something went wrong.");
        return;
      }
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setDisconnecting(false);
    }
  }

  async function handleRefresh() {
    setError(null);
    setRefreshing(true);
    try {
      if (provider === "health_connect" || provider === "healthkit") {
        await syncHealthConnect(INITIAL_BACKFILL_DAYS);
        void loadStepSources();
      } else {
        const res = await fetch("/api/wearables/fitbit/refresh", { method: "POST" });
        const body = await res.json();
        if (body.status !== "ok") {
          setError(body.message ?? "Something went wrong.");
          return;
        }
      }
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setRefreshing(false);
    }
  }

  // Brands with nothing to switch on (Apple Watch, phone only) go straight
  // to the permission screen; the rest see their sharing steps first.
  function chooseBrand(brand: WearableBrandOption) {
    // Fitbit / Pixel Watch connect straight to Google Health's own API
    // (2026-12-15): exact daily totals with no Health Connect setup. The
    // sign-in opens in an in-app browser panel and the callback sends
    // them back into the app (2026-12-17, fitbit-connect-client.ts).
    if (brand.id === "google_health") {
      setError(null);
      void startFitbitConnect().then((message) => {
        if (message) setError(message);
      });
      return;
    }
    setChosenBrand(brand);
    storeBrand(brand);
    if (connected) {
      // Picked from "Steps look low?" while already connected. A member
      // connected some other way (old Fitbit sign-in) is moved onto
      // Health Connect first, since that's what the check reads.
      setSetupStage("closed");
      if (provider === "health_connect") {
        void runSharingCheck(brand);
      } else {
        void handleConnectHealthConnect(brand);
      }
      return;
    }
    if (platform && brand.steps[platform].length === 0) {
      void handleConnectHealthConnect(brand);
      return;
    }
    setSetupStage("steps");
  }

  async function handleConnectHealthConnect(brand: WearableBrandOption | null = chosenBrand) {
    setError(null);
    setConnecting(true);
    try {
      const result = await connectHealthConnect();
      if (!result.connected) {
        setError(result.reason ?? "Couldn't connect to your health data.");
        return;
      }
      router.refresh();
      setSetupStage("closed");
      if (brand) void runSharingCheck(brand);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setConnecting(false);
    }
  }

  async function handleCheckAgain(brand: WearableBrandOption) {
    try {
      await syncHealthConnect(INITIAL_BACKFILL_DAYS);
      router.refresh();
    } catch {
      // The check below still tells the member where things stand.
    }
    await runSharingCheck(brand);
  }

  async function handleOpenHealthConnect() {
    setError(null);
    try {
      await openHealthConnectSettings();
    } catch {
      setError("Couldn't open Health Connect from here. Find it by searching Health Connect in your phone's Settings.");
    }
  }

  function renderPicker() {
    if (!platform) return null;
    return (
      <div className="mt-4">
        <p className="text-sm font-semibold">What do you wear?</p>
        <div className="mt-2 space-y-2">
          {brandsForPlatform(platform)
            .filter((brand) => fitbitAvailable || brand.id !== "google_health")
            .map((brand) => (
            <button
              key={brand.id}
              type="button"
              onClick={() => chooseBrand(brand)}
              disabled={connecting}
              className={`${secondaryButtonClass} text-left`}
            >
              {brand.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setSetupStage("closed")} className="mt-3 text-sm text-card-light-muted underline">
          Cancel
        </button>
      </div>
    );
  }

  function renderSharingCheck() {
    if (!sharingCheck) return null;
    const { brand, status } = sharingCheck;
    if (status === "checking") {
      return <p className="mt-3 text-sm text-card-light-muted">Checking your {brand.label} is sharing steps...</p>;
    }
    if (status === "sharing") {
      return <p className="mt-3 text-sm text-card-light-muted">Your {brand.label} is sharing its steps with us.</p>;
    }
    return (
      <div className="mt-4 rounded-lg border border-danger/50 p-4">
        <p className="text-sm font-semibold">Your {brand.label} isn&apos;t sharing its steps yet</p>
        <p className="mt-1 text-sm text-card-light-muted">
          So far we only see the steps your phone counts on its own. To fix it:
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
          {brand.steps.android.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-card-light-muted">{PRIORITY_STEP.android}</p>
        {brand.playStoreId && brand.androidAppName && (
          <>
            <a
              href={`https://play.google.com/store/apps/details?id=${brand.playStoreId}`}
              className={`${buttonClass} mt-4 block`}
            >
              Open {brand.androidAppName}
            </a>
            <p className="mt-1 text-xs text-card-light-muted">Opens its Play Store page. Tap Open there.</p>
          </>
        )}
        <button type="button" onClick={handleOpenHealthConnect} className={`${secondaryButtonClass} mt-2`}>
          Open Health Connect
        </button>
        <button type="button" onClick={() => handleCheckAgain(brand)} className={`${secondaryButtonClass} mt-2`}>
          I&apos;ve done it, check again
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-card-light-border p-5">
      <p className="text-sm font-semibold">Connection</p>

      {!connected ? (
        <>
          <p className="mt-1 text-sm text-card-light-muted">
            Connect a wearable to bring your steps, sleep and resting heart rate into your AI Coach. We read this data to
            personalise your weekly check-in — nothing is shared, and you can disconnect at any time.
          </p>
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          {!onDeviceHealthAvailable || !platform ? (
            !fitbitAvailable ? (
              <p className="mt-3 text-sm text-card-light-muted">Connect your watch in the My Fit Pod app on your phone.</p>
            ) : (
            <>
              <a
                href={FITBIT_CONNECT_PATH}
                onClick={(event) => {
                  // In the phone app, open Google's sign-in in the in-app panel instead.
                  event.preventDefault();
                  setError(null);
                  void startFitbitConnect().then((message) => {
                    if (message) setError(message);
                  });
                }}
                className={`${buttonClass} mt-4 block`}
              >
                Connect Fitbit or Pixel Watch
              </a>
              <p className="mt-3 text-sm text-card-light-muted">
                Other watches connect in the My Fit Pod app on your phone.
              </p>
            </>
            )
          ) : setupStage === "closed" ? (
            <button type="button" onClick={() => setSetupStage("pick")} className={`${buttonClass} mt-4`}>
              Connect your watch
            </button>
          ) : setupStage === "pick" ? (
            renderPicker()
          ) : chosenBrand ? (
            <div className="mt-4">
              <p className="text-sm font-semibold">First, let your {chosenBrand.label} share with {storeName(platform)}</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {chosenBrand.steps[platform].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="mt-3 text-sm text-card-light-muted">{PRIORITY_STEP[platform]}</p>
              <p className="mt-2 text-xs text-card-light-muted">Menu names can differ slightly between app versions.</p>
              <button type="button" onClick={() => handleConnectHealthConnect()} disabled={connecting} className={`${buttonClass} mt-4`}>
                {connecting ? "Connecting..." : `Done, connect ${storeName(platform)}`}
              </button>
              <button type="button" onClick={() => setSetupStage("pick")} disabled={connecting} className={`${secondaryButtonClass} mt-2`}>
                Back
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-card-light-muted">Connected via {provider ? PROVIDER_LABEL[provider] : "a wearable"}.</p>
          <p className="mt-3 text-sm text-card-light-muted">
            {lastSyncedDate ? `Last synced ${lastSyncedDate}.` : "No data synced yet — refresh below to pull it in now."}
          </p>
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          {renderSharingCheck()}
          {platform === "android" && provider === "health_connect" && (stepSources || stepSourcesError) && (
            <div className="mt-4 rounded-lg border border-card-light-border p-4">
              <p className="text-sm font-semibold">Where your steps come from</p>
              <p className="mt-1 text-xs text-card-light-muted">
                Each app&apos;s steps as Health Connect gives them to us. We use the biggest each day.
              </p>
              {stepSourcesError ? (
                <p className="mt-2 text-sm text-danger">Couldn&apos;t read your steps from Health Connect.</p>
              ) : stepSources && stepSources.length === 0 ? (
                <p className="mt-2 text-sm">No steps in Health Connect for the last 3 days.</p>
              ) : (
                stepSources?.map((d) => (
                  <div key={d.day} className="mt-2">
                    <p className="text-xs font-semibold">{dayLabel(d.day)}</p>
                    {d.sources.map((src) => (
                      <p key={src.sourceId} className="flex justify-between text-sm">
                        <span className="truncate pr-2">{sourceLabel(src.sourceId, src.sourceName)}</span>
                        <span>{src.steps.toLocaleString("en-GB")}</span>
                      </p>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}
          {platform === "android" &&
            (setupStage === "pick" ? (
              renderPicker()
            ) : (
              <button type="button" onClick={() => setSetupStage("pick")} className={`${secondaryButtonClass} mt-4`}>
                Steps look low? Check your watch
              </button>
            ))}
          <button type="button" onClick={handleRefresh} disabled={refreshing} className={`${buttonClass} mt-4`}>
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <button type="button" onClick={handleDisconnect} disabled={disconnecting} className={`${dangerButtonClass} mt-2`}>
            {disconnecting ? "Disconnecting..." : "Disconnect"}
          </button>
        </>
      )}
    </div>
  );
}
