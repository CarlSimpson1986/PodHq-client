// Pure scoring for challenges (no server-only import, so it's unit-
// testable). See src/lib/challenges.ts for where the rows come from.
import { londonDateString } from "@/lib/london-time";

export type ChallengeStatus = "upcoming" | "active" | "finished";

/** Ended early by staff counts as finished, whatever the dates say. Dates are "YYYY-MM-DD" in Europe/London. */
export function challengeStatus(startsOn: string, endsOn: string, endedAt: string | null, today: string): ChallengeStatus {
  if (endedAt) return "finished";
  if (today < startsOn) return "upcoming";
  if (today > endsOn) return "finished";
  return "active";
}

export interface RankedParticipant {
  memberId: number;
  sessions: number;
  rank: number;
}

/**
 * One session per UK calendar day with at least one successful unlock.
 * Ties on sessions go to whoever reached that count first (the time of
 * their last counted day's first unlock), then to whoever joined first,
 * so the order is stable and decided in advance.
 */
export function rankParticipants(
  participants: { memberId: number; joinedAt: string }[],
  unlocks: { member_id: number; attempted_at: string }[]
): RankedParticipant[] {
  // member -> London day -> earliest unlock that day (ms)
  const firstUnlockByDay = new Map<number, Map<string, number>>();
  for (const unlock of unlocks) {
    const at = Date.parse(unlock.attempted_at);
    const day = londonDateString(new Date(at));
    const days = firstUnlockByDay.get(unlock.member_id) ?? new Map<string, number>();
    const existing = days.get(day);
    if (existing === undefined || at < existing) days.set(day, at);
    firstUnlockByDay.set(unlock.member_id, days);
  }

  const scored = participants.map((p) => {
    const days = firstUnlockByDay.get(p.memberId);
    const times = days ? [...days.values()] : [];
    return {
      memberId: p.memberId,
      sessions: times.length,
      reachedAt: times.length ? Math.max(...times) : Number.POSITIVE_INFINITY,
      joinedAt: p.joinedAt,
    };
  });

  scored.sort((a, b) => b.sessions - a.sessions || a.reachedAt - b.reachedAt || a.joinedAt.localeCompare(b.joinedAt) || a.memberId - b.memberId);
  return scored.map((s, i) => ({ memberId: s.memberId, sessions: s.sessions, rank: i + 1 }));
}
