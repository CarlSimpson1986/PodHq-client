import { notFound, redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { getChallengeDetailForMember } from "@/lib/challenges";
import { NoMemberProfile } from "@/components/no-member-profile";
import { PageHero } from "@/components/page-hero";
import { BottomNav } from "@/components/bottom-nav";
import { PodAssistBubble } from "@/components/pod-assist-bubble";
import { ChallengeDetailView } from "@/components/challenge-detail-view";

export default async function ChallengeDetailPage({ params }: { params: Promise<{ id: string }> }) {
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

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const challenge = await getChallengeDetailForMember(id, member.id, member.gym);
  if (!challenge) notFound();

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <PageHero title="Challenge" subtitle={challenge.gym ?? "Every gym"} />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md">
          <ChallengeDetailView challenge={challenge} />
        </div>
      </div>
      <PodAssistBubble />
      <BottomNav />
    </main>
  );
}
