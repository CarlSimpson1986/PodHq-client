import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { listChallengesForMember } from "@/lib/challenges";
import { getMonthlySessionsLeaderboard, getWeeklyStepsLeaderboard, getStreakLeaderboard } from "@/lib/coach/leaderboard";
import { NoMemberProfile } from "@/components/no-member-profile";
import { PageHero } from "@/components/page-hero";
import { BottomNav } from "@/components/bottom-nav";
import { PodAssistBubble } from "@/components/pod-assist-bubble";
import { ChallengesList } from "@/components/challenges-list";
import { LeaderboardView } from "@/components/leaderboard-view";
import { CommunityTabs, type CommunityTab } from "@/components/community-tabs";

// Community hub (2026-12-05): Challenges and Leaderboard under one
// banner, with room for the challenge feeds later. /challenges and
// /leaderboard still work on their own.
export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return <NoMemberProfile />;
  }

  const { tab } = await searchParams;
  const initialTab: CommunityTab = tab === "leaderboard" ? "leaderboard" : "challenges";

  const [challenges, sessions, streaks, steps] = await Promise.all([
    listChallengesForMember(member.id, member.gym),
    getMonthlySessionsLeaderboard(member.id),
    getStreakLeaderboard(member.id),
    getWeeklyStepsLeaderboard(member.id),
  ]);

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <PageHero title="Community" subtitle="Challenges and leaderboards, every gym" />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md">
          <CommunityTabs
            initialTab={initialTab}
            challenges={<ChallengesList challenges={challenges} homeGym={member.gym} />}
            leaderboard={
              <LeaderboardView initialOptedIn={member.leaderboard_opt_in} initialSessions={sessions} initialStreaks={streaks} initialSteps={steps} />
            }
          />
        </div>
      </div>
      <PodAssistBubble />
      <BottomNav />
    </main>
  );
}
