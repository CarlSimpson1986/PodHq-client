import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { listChallengesForMember } from "@/lib/challenges";
import { NoMemberProfile } from "@/components/no-member-profile";
import { PageHero } from "@/components/page-hero";
import { BottomNav } from "@/components/bottom-nav";
import { PodAssistBubble } from "@/components/pod-assist-bubble";
import { ChallengesList } from "@/components/challenges-list";

// Challenges, Phase 1 (2026-12-05): official challenges created in podHq.
// A member sees network-wide ones plus their home gym's. Same main
// BottomNav as /leaderboard, since challenges aren't a Coach feature.
export default async function ChallengesPage() {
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

  const challenges = await listChallengesForMember(member.id, member.gym);

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <PageHero title="Challenges" subtitle="Turn up, tick off sessions, beat the target" />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md">
          <ChallengesList challenges={challenges} homeGym={member.gym} />
        </div>
      </div>
      <PodAssistBubble />
      <BottomNav />
    </main>
  );
}
