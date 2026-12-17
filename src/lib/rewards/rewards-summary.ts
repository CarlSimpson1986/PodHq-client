import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { visitCard, type VisitCard } from "@/lib/rewards/visit-card";

// A member's visit card for the Rewards page and the Home card (2026-12-17).

const RECENT_LENGTH = 10;

export interface RewardsActive {
  status: "active";
  card: VisitCard;
  /** Most recent counted visit days (London dates), newest first. */
  recentVisits: string[];
  /** When each free session was added, newest first. */
  rewardDates: string[];
}

export type RewardsSummary =
  | RewardsActive
  // Staff accounts, and members whose home gym has turned rewards off.
  | { status: "unavailable"; reason: "excluded" | "gym_opted_out" };

export async function getRewardsSummary(member: { id: number; gym: string; auth_user_id: string | null }): Promise<RewardsSummary> {
  const admin = createAdminClient();

  const [memberResult, staffResult, gymResult] = await Promise.all([
    admin.from("members").select("rewards_excluded").eq("id", member.id).maybeSingle<{ rewards_excluded: boolean }>(),
    member.auth_user_id
      ? admin.from("users_gyms").select("user_id", { count: "exact", head: true }).eq("user_id", member.auth_user_id)
      : Promise.resolve({ count: 0, error: null }),
    admin.from("gym_rewards_settings").select("rewards_enabled").eq("gym", member.gym).maybeSingle<{ rewards_enabled: boolean }>(),
  ]);
  if (memberResult.error) throw new Error(memberResult.error.message);
  if (staffResult.error) throw new Error(staffResult.error.message);
  if (gymResult.error) throw new Error(gymResult.error.message);

  if (memberResult.data?.rewards_excluded || (staffResult.count ?? 0) > 0) {
    return { status: "unavailable", reason: "excluded" };
  }
  if (gymResult.data && !gymResult.data.rewards_enabled) {
    return { status: "unavailable", reason: "gym_opted_out" };
  }

  const [visitsResult, rewardsResult] = await Promise.all([
    admin
      .from("points_ledger")
      .select("source_key", { count: "exact" })
      .eq("member_id", member.id)
      .eq("reason", "visit")
      .order("source_key", { ascending: false })
      .limit(RECENT_LENGTH),
    admin
      .from("credits")
      .select("created_at")
      .eq("member_id", member.id)
      .eq("reason", "visit_reward")
      .gt("amount", 0)
      .order("created_at", { ascending: false })
      .limit(RECENT_LENGTH),
  ]);
  if (visitsResult.error) throw new Error(visitsResult.error.message);
  if (rewardsResult.error) throw new Error(rewardsResult.error.message);

  return {
    status: "active",
    card: visitCard(visitsResult.count ?? 0),
    recentVisits: (visitsResult.data ?? []).map((r: { source_key: string }) => r.source_key),
    rewardDates: (rewardsResult.data ?? []).map((r: { created_at: string }) => r.created_at),
  };
}
