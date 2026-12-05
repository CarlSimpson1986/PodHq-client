import Link from "next/link";
import { TrophyIcon } from "@/components/icons";
import type { CommunitySummary } from "@/lib/community";

// One card for Challenges + Leaderboard (2026-12-05), with live lines so
// it's worth its spot on Home. `id` keeps the guided tour's anchor.
export function CommunityCard({ id, summary }: { id: string; summary: CommunitySummary }) {
  const lines: string[] = [];
  if (summary.joinedChallenge) {
    lines.push(`${summary.joinedChallenge.title}: ${summary.joinedChallenge.progress} of ${summary.joinedChallenge.target} sessions`);
  } else if (summary.activeChallenges > 0) {
    lines.push(`${summary.activeChallenges} challenge${summary.activeChallenges === 1 ? "" : "s"} running. Join in.`);
  } else {
    lines.push("Challenges and leaderboards, every gym.");
  }
  if (summary.sessionsRank !== null) {
    lines.push(`You're #${summary.sessionsRank} on sessions this month`);
  }

  return (
    <Link id={id} href="/community" prefetch={false} className="card-light flex flex-col items-center p-5 text-center">
      <TrophyIcon className="h-6 w-6 text-card-light-foreground" />
      <p className="mt-2 text-base font-semibold">Community</p>
      {lines.map((line) => (
        <p key={line} className="mt-1 text-sm text-card-light-muted">
          {line}
        </p>
      ))}
    </Link>
  );
}
