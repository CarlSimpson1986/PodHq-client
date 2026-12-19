import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addLondonDays, londonDateString, londonWallTimeToUtc } from "@/lib/london-time";
import { sendPush } from "@/lib/push/send";
import { REWARDS_START_DATE, VISITS_PER_REWARD, unlockCountsAsVisit } from "@/lib/rewards/visit-card";

// Visit card payouts (2026-12-17), run by the /api/rewards/award cron.
// Records one visit per member per London day with a successful unlock
// (points_ledger, keyed by points_ledger_once_idx so repeated runs never
// count a day twice), then asks the database for any free sessions owed
// (grant_visit_rewards, podHq 0124, which locks per member so overlapping
// runs never pay twice). Each run looks back a few days, so a missed run
// is caught up by the next one.

const PAGE_SIZE = 1000;
const IN_CHUNK = 300;
const VISIT_LOOKBACK_DAYS = 3;

interface MemberRow {
  id: number;
  gym: string;
  auth_user_id: string | null;
  rewards_excluded: boolean;
}

export interface AwardResult {
  visits: number;
  freeSessions: number;
}

function laterDay(a: string, b: string): string {
  return a > b ? a : b;
}

function startOfLondonDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return londonWallTimeToUtc(y, m, d, 0);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Who can earn: not switched out by staff, not a podHq login (staff and
 * owners), and their home gym hasn't turned rewards off. Home gym because
 * the home gym pays for its members' free sessions.
 */
async function loadEligibility(memberIds: number[]): Promise<Set<number>> {
  const admin = createAdminClient();
  if (memberIds.length === 0) return new Set();

  const [staffResult, settingsResult] = await Promise.all([
    admin.from("users_gyms").select("user_id"),
    admin.from("gym_rewards_settings").select("gym").eq("rewards_enabled", false),
  ]);
  if (staffResult.error) throw new Error(staffResult.error.message);
  if (settingsResult.error) throw new Error(settingsResult.error.message);
  const staffUserIds = new Set((staffResult.data ?? []).map((r: { user_id: string }) => r.user_id));
  const optedOutGyms = new Set((settingsResult.data ?? []).map((r: { gym: string }) => r.gym));

  const eligible = new Set<number>();
  for (const ids of chunk(memberIds, IN_CHUNK)) {
    const { data, error } = await admin.from("members").select("id, gym, auth_user_id, rewards_excluded").in("id", ids).returns<MemberRow[]>();
    if (error) throw new Error(error.message);
    for (const m of data ?? []) {
      if (m.rewards_excluded) continue;
      if (m.auth_user_id && staffUserIds.has(m.auth_user_id)) continue;
      if (optedOutGyms.has(m.gym)) continue;
      eligible.add(m.id);
    }
  }
  return eligible;
}

/** Successful room unlocks since `since`: member and London day. */
async function getVisitDays(since: Date): Promise<Map<number, Set<string>>> {
  const admin = createAdminClient();
  const byMember = new Map<number, Set<string>>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("pod_access_events")
      .select("id, member_id, attempted_at, kisi_response")
      .eq("success", true)
      .gte("attempted_at", since.toISOString())
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    for (const row of page as { member_id: number; attempted_at: string; kisi_response: string | null }[]) {
      if (!unlockCountsAsVisit(row.kisi_response)) continue;
      const day = londonDateString(new Date(row.attempted_at));
      const days = byMember.get(row.member_id) ?? new Set<string>();
      days.add(day);
      byMember.set(row.member_id, days);
    }
    if (page.length < PAGE_SIZE) break;
  }
  return byMember;
}

export async function awardVisitRewards(now: Date = new Date()): Promise<AwardResult> {
  const today = londonDateString(now);
  if (today < REWARDS_START_DATE) return { visits: 0, freeSessions: 0 };

  const sinceDay = laterDay(REWARDS_START_DATE, londonDateString(addLondonDays(now, -VISIT_LOOKBACK_DAYS)));
  const visitDays = await getVisitDays(startOfLondonDay(sinceDay));
  const eligible = await loadEligibility([...visitDays.keys()]);

  const rows: { member_id: number; points: number; reason: "visit"; source_key: string }[] = [];
  for (const [memberId, days] of visitDays) {
    if (!eligible.has(memberId)) continue;
    for (const day of days) {
      if (day < REWARDS_START_DATE) continue;
      rows.push({ member_id: memberId, points: 1, reason: "visit", source_key: day });
    }
  }

  const admin = createAdminClient();
  for (const batch of chunk(rows, 500)) {
    const { error } = await admin
      .from("points_ledger")
      .upsert(batch, { onConflict: "member_id,reason,source_key", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }

  let freeSessions = 0;
  for (const memberId of new Set(rows.map((r) => r.member_id))) {
    const { data, error } = await admin.rpc("grant_visit_rewards", {
      p_member_id: memberId,
      p_visits_per_reward: VISITS_PER_REWARD,
    });
    if (error) throw new Error(error.message);
    const granted = typeof data === "number" ? data : 0;
    if (granted > 0) {
      freeSessions += granted;
      await sendPush({
        memberId,
        title: "You've earned a free session",
        body: `That's ${VISITS_PER_REWARD} visits. A free session credit has been added to your account.`,
        url: "/rewards",
      }).catch((err: unknown) => {
        console.error("[rewards] push failed", { memberId, error: err instanceof Error ? err.message : err });
      });
    }
  }

  return { visits: rows.length, freeSessions };
}
