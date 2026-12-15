"use client";

import { Capacitor } from "@capacitor/core";
import { Health, type HealthSample, type HealthDataType } from "@capgo/capacitor-health";

// On-device health data (Health Connect on Android, HealthKit on iOS)
// only exists as a native API — there's no web/PWA fallback (unlike
// Fitbit, which is a plain OAuth flow that works in any browser). Gate
// every entry point on this so the option only ever appears inside a
// native app, never the PWA. iOS support added 2026-09-09 — untested on
// a real device/simulator (no Mac available this session), verified only
// via @capgo/capacitor-health's own iOS Swift source supporting the same
// HealthDataType identifiers this file already reads.
export function isOnDeviceHealthSupported(): boolean {
  if (!Capacitor.isNativePlatform()) return false;
  const platform = Capacitor.getPlatform();
  return platform === "android" || platform === "ios";
}

// Which on-device provider this platform actually is — threaded through
// to the connect route so a member's connection row (and the label shown
// to them) reflects their own OS's health app, not a generic one.
export function onDeviceHealthProvider(): "health_connect" | "healthkit" | null {
  if (!Capacitor.isNativePlatform()) return null;
  const platform = Capacitor.getPlatform();
  if (platform === "android") return "health_connect";
  if (platform === "ios") return "healthkit";
  return null;
}

const READ_TYPES: HealthDataType[] = ["steps", "sleep", "restingHeartRate", "heartRateVariability"];

// Days of history to pull on first connect, so the recovery baseline
// (RECOVERY_MIN_BASELINE_DAYS, currently 5) doesn't need almost a week of
// app-opens to fill in — most Health Connect providers already hold this
// much on-device history from before the member ever connected here.
export const INITIAL_BACKFILL_DAYS = 14;

// Days to re-pull on every subsequent sync (app foreground / Health tab
// open) — small on purpose. This isn't a background sync (Health Connect
// has no push-to-server mechanism; see 0079's migration comment), so each
// open just re-sends a short recent window, which naturally self-heals any
// gap from a missed day without re-sending weeks of unchanged history.
const ROUTINE_SYNC_DAYS = 3;

interface DailySnapshot {
  recordedDate: string;
  steps: number | null;
  sleepMinutes: number | null;
  restingHeartRate: number | null;
  hrvMs: number | null;
}

// The phone's own calendar date for an ISO timestamp. Fixed 2026-12-15:
// this used to slice the UTC date out of the ISO string, which in summer
// time files anything between midnight and 1am under the day before.
function toDateKey(isoDate: string): string {
  const d = new Date(isoDate);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

async function queryDailyAggregate(
  dataType: HealthDataType,
  aggregation: "sum" | "average",
  startDate: string,
  endDate: string
): Promise<Map<string, number>> {
  const result = await Health.queryAggregated({ dataType, startDate, endDate, bucket: "day", aggregation });
  const byDate = new Map<string, number>();
  for (const sample of result.samples) {
    byDate.set(toDateKey(sample.startDate), Math.round(sample.value));
  }
  return byDate;
}

// sleep/heartRateVariability aren't supported by Health Connect's native
// aggregation API on Android at all — confirmed live, not documented:
// queryAggregated throws "Aggregated queries are not supported for sleep
// data. Use readSamples instead." (same for heartRateVariability). Reads
// raw samples and buckets by calendar day client-side instead — sum for
// sleep (total minutes that day, matching what a 'day'/'sum' aggregate
// would have produced), average for HRV.
async function queryDailySamples(
  dataType: HealthDataType,
  reduce: "sum" | "average",
  startDate: string,
  endDate: string
): Promise<Map<string, number>> {
  const result = await Health.readSamples({ dataType, startDate, endDate, limit: 500 });
  const byDate = new Map<string, HealthSample[]>();
  for (const sample of result.samples) {
    const key = toDateKey(sample.startDate);
    const existing = byDate.get(key) ?? [];
    existing.push(sample);
    byDate.set(key, existing);
  }

  const reduced = new Map<string, number>();
  for (const [date, samples] of byDate) {
    const total = samples.reduce((sum, s) => sum + s.value, 0);
    reduced.set(date, Math.round(reduce === "sum" ? total : total / samples.length));
  }
  return reduced;
}

// Per app per day step totals with each app's overlapping records counted
// once (2026-12-15). An app re-syncing can write the same stretch of time
// again; Health Connect's own total ignores that, a plain sum doesn't
// (a Fitbit 20,566 day came out 23,080). Records are taken in start
// order and any part of one that an earlier record from the same app
// already covered is dropped, assuming steps spread evenly across a
// record.
function stepsPerDayPerSource(samples: HealthSample[]): Map<string, Map<string, { sourceName: string | null; steps: number }>> {
  const bySource = new Map<string, HealthSample[]>();
  for (const sample of samples) {
    const sourceId = sample.sourceId ?? sample.sourceName ?? "unknown";
    const list = bySource.get(sourceId) ?? [];
    list.push(sample);
    bySource.set(sourceId, list);
  }
  const out = new Map<string, Map<string, { sourceName: string | null; steps: number }>>();
  for (const [sourceId, list] of bySource) {
    list.sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate));
    let coveredUntil = -Infinity;
    for (const sample of list) {
      const start = Date.parse(sample.startDate);
      const end = Math.max(start, Date.parse(sample.endDate));
      let counted: number;
      if (end <= coveredUntil) {
        counted = 0;
      } else if (start >= coveredUntil || end === start) {
        counted = sample.value;
      } else {
        counted = sample.value * ((end - coveredUntil) / (end - start));
      }
      coveredUntil = Math.max(coveredUntil, end);
      if (counted <= 0) continue;
      const day = toDateKey(sample.startDate);
      const days = out.get(day) ?? new Map<string, { sourceName: string | null; steps: number }>();
      const current = days.get(sourceId) ?? { sourceName: sample.sourceName ?? null, steps: 0 };
      current.steps += counted;
      days.set(sourceId, current);
      out.set(day, days);
    }
  }
  return out;
}

// Steps per day from the single app that counted the most (2026-12-15).
// Health Connect's own daily total takes, for any overlapping stretch,
// whichever app is highest in the member's "Data sources and priority"
// list. The phone's own counter often sits above the watch app there,
// and some phones won't let it be reordered, so a 20k watch day came
// through as the phone's 7k. Summing each source separately and taking
// the biggest avoids that without double counting (watch + phone would
// count the same walk twice).
async function queryDailyStepsBestSource(startDate: string, endDate: string): Promise<Map<string, number>> {
  const result = await Health.readSamples({ dataType: "steps", startDate, endDate, limit: 100000 });
  const best = new Map<string, number>();
  for (const [day, bySource] of stepsPerDayPerSource(result.samples)) {
    best.set(day, Math.round(Math.max(...[...bySource.values()].map((v) => v.steps))));
  }
  return best;
}

async function queryDailySteps(startDate: string, endDate: string): Promise<Map<string, number>> {
  const [aggregate, bestSource] = await Promise.all([
    queryDailyAggregate("steps", "sum", startDate, endDate),
    queryDailyStepsBestSource(startDate, endDate).catch(() => new Map<string, number>()),
  ]);
  const merged = new Map(aggregate);
  for (const [day, value] of bestSource) {
    merged.set(day, Math.max(value, merged.get(day) ?? 0));
  }
  return merged;
}

async function readRecentSnapshots(days: number): Promise<DailySnapshot[]> {
  const end = new Date();
  // Start at the phone's local midnight. Fixed 2026-12-15: the plugin's
  // 'day' bucket is 24 hours counted from the start time, not a calendar
  // day, so starting at "now" made every stored "day" run from this time
  // yesterday to this time today, mixing two days' steps under one date.
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days);
  const startDate = start.toISOString();
  const endDate = end.toISOString();

  const [steps, sleep, restingHeartRate, hrv] = await Promise.all([
    queryDailySteps(startDate, endDate),
    queryDailySamples("sleep", "sum", startDate, endDate),
    queryDailyAggregate("restingHeartRate", "average", startDate, endDate),
    queryDailySamples("heartRateVariability", "average", startDate, endDate),
  ]);

  const dates = new Set([...steps.keys(), ...sleep.keys(), ...restingHeartRate.keys(), ...hrv.keys()]);
  // Today is deliberately excluded, same as getRecentWearableSnapshots'
  // baseline window server-side — a partial, still-in-progress day isn't
  // a real data point yet, it'd just understate steps/sleep vs. every
  // other synced day.
  const todayKey = toDateKey(end.toISOString());
  dates.delete(todayKey);

  return Array.from(dates).map((recordedDate) => ({
    recordedDate,
    steps: steps.get(recordedDate) ?? null,
    sleepMinutes: sleep.get(recordedDate) ?? null,
    restingHeartRate: restingHeartRate.get(recordedDate) ?? null,
    hrvMs: hrv.get(recordedDate) ?? null,
  }));
}

async function postSnapshots(snapshots: DailySnapshot[]): Promise<void> {
  if (snapshots.length === 0) return;
  const res = await fetch("/api/wearables/health-connect/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ snapshots }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? "Sync failed.");
  }
}

// Requests permission, records the connection server-side, and does an
// immediate backfilled sync so the member sees real data on the Health
// tab right away rather than an empty "calibrating" state.
export async function connectHealthConnect(): Promise<{ connected: boolean; reason?: string }> {  const provider = onDeviceHealthProvider();
  if (!provider) {
    return { connected: false, reason: "Not supported on this platform." };
  }

  const availability = await Health.isAvailable();
  if (!availability.available) {
    return { connected: false, reason: availability.reason ?? "Health data isn't available on this device." };
  }

  const status = await Health.requestAuthorization({ read: READ_TYPES });
  if (!status.readAuthorized.includes("steps")) {
    return { connected: false, reason: "Permission was declined." };
  }

  const connectRes = await fetch("/api/wearables/health-connect/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider }),
  });
  if (!connectRes.ok) {
    return { connected: false, reason: "Couldn't save the connection. Try again." };
  }

  const snapshots = await readRecentSnapshots(INITIAL_BACKFILL_DAYS);
  await postSnapshots(snapshots);
  return { connected: true };
}

// Which apps wrote the member's step records over the last two days
// (Health Connect package names), 2026-12-15. Lets the Health tab spot a
// watch whose app isn't sharing yet, the case where only the phone's own
// lower count reaches us. Android only: HealthKit doesn't report sources
// the same way, and the check hasn't been tried there.
export async function getRecentStepSourceIds(): Promise<string[]> {
  if (onDeviceHealthProvider() !== "health_connect") return [];
  const end = new Date();
  const start = new Date(end.getTime() - 2 * 24 * 60 * 60 * 1000);
  const result = await Health.readSamples({
    dataType: "steps",
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    limit: 2000,
  });
  return [...new Set(result.samples.map((s) => s.sourceId).filter((id): id is string => Boolean(id)))];
}

export interface StepSourceDay {
  day: string;
  sources: { sourceId: string; sourceName: string | null; steps: number }[];
}

// Steps per app per day for the last `days` days including today, for
// the Health page's "Where your steps come from" box (2026-12-15). Shows
// the member, and us, exactly what Health Connect hands over, so a watch
// that isn't sharing is visible instead of guessed at.
export async function getStepsBySource(days = 3): Promise<StepSourceDay[]> {
  const end = new Date();
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (days - 1));
  const result = await Health.readSamples({
    dataType: "steps",
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    limit: 100000,
  });
  return [...stepsPerDayPerSource(result.samples).entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, bySource]) => ({
      day,
      sources: [...bySource.entries()]
        .map(([sourceId, v]) => ({ sourceId, sourceName: v.sourceName, steps: Math.round(v.steps) }))
        .sort((x, y) => y.steps - x.steps),
    }));
}

// Opens Health Connect's own settings (data sources and priority live
// there). Older app builds may lack this in the native plugin, so callers
// fall back to written directions when it throws.
export async function openHealthConnectSettings(): Promise<void> {
  await Health.openHealthConnectSettings();
}

// Called opportunistically (Health tab mount, app foreground) — see the
// module comment on ROUTINE_SYNC_DAYS for why this can't be a background
// cron the way Fitbit's sync is.
// The Refresh button passes INITIAL_BACKFILL_DAYS so a member can redo
// two weeks after fixing their watch's sharing; opening the page uses
// the short routine window.
export async function syncHealthConnect(days: number = ROUTINE_SYNC_DAYS): Promise<void> {
  const snapshots = await readRecentSnapshots(days);
  await postSnapshots(snapshots);
}
