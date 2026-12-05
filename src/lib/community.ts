import "server-only";
import { listChallengesForMember } from "@/lib/challenges";
import { getMonthlySessionsLeaderboard } from "@/lib/coach/leaderboard";

// The live lines on the Community card (Home and the Coach dashboard):
// what's running, the member's own challenge progress, and their rank on
// the monthly sessions board (only if they've opted in to appear on it).

export interface CommunitySummary {
  activeChallenges: number;
  joinedChallenge: { title: string; progress: number; target: number } | null;
  sessionsRank: number | null;
}

export async function getCommunitySummary(memberId: number, memberGym: string, leaderboardOptIn: boolean): Promise<CommunitySummary> {
  const [challenges, sessionsBoard] = await Promise.all([
    listChallengesForMember(memberId, memberGym),
    leaderboardOptIn ? getMonthlySessionsLeaderboard(memberId) : Promise.resolve([]),
  ]);

  const active = challenges.filter((c) => c.status === "active");
  const joined = active.find((c) => c.joined && c.myProgress !== null);
  const selfIndex = sessionsBoard.findIndex((e) => e.isSelf);

  return {
    activeChallenges: active.length,
    joinedChallenge: joined ? { title: joined.title, progress: joined.myProgress ?? 0, target: joined.target } : null,
    sessionsRank: selfIndex >= 0 ? selfIndex + 1 : null,
  };
}
