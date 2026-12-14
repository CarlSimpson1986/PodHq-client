import Link from "next/link";
import { TrophyIcon } from "@/components/icons";
import type { CommunitySummary } from "@/lib/community";

// One card for Challenges + Leaderboard (2026-12-05), with live lines so
// it's worth its spot on Home. `id` keeps the guided tour's anchor.
export function CommunityCard({ id, summary }: { id: string; summary: CommunitySummary }) {
  const lines: string[] = [];
  if (summary.joinedChallenge) {
    const { title, progress, target } = summary.joinedChallenge;
    lines.push(
      progress >= target
        ? `${title}: all ${target} done. Challenge smashed.`
        : `${title}: ${progress} down, ${target - progress} to go. Don't stop now.`
    );
  } else if (summary.activeChallenges === 1) {
    lines.push("A challenge is live. Are you in?");
  } else if (summary.activeChallenges > 1) {
    lines.push(`${summary.activeChallenges} challenges are live. Pick your fight.`);
  } else {
    lines.push("See who's putting the work in, across every pod.");
  }
  if (summary.sessionsRank === 1) {
    lines.push("You're #1 this month. Everyone's chasing you.");
  } else if (summary.sessionsRank !== null) {
    lines.push(`You're #${summary.sessionsRank} this month. #${summary.sessionsRank - 1} is within reach.`);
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
