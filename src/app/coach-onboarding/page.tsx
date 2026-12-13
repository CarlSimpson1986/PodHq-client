import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { getCoachProfile } from "@/lib/coach/coach-profile";
import { NoMemberProfile } from "@/components/no-member-profile";
import { PageHero } from "@/components/page-hero";
import { HomeIcon } from "@/components/icons";
import { CoachOnboardingFlow } from "@/components/coach-onboarding-flow";

export default async function CoachOnboardingPage() {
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

  // Already onboarded — nothing new to answer, back to Home.
  const existingProfile = await getCoachProfile(member.id);
  if (existingProfile) {
    redirect("/");
  }

  return (
    <main className="flex min-h-full flex-1 flex-col">
      <PageHero title="Your free Premium trial" subtitle="Here's what you get, then a quick setup." icon={HomeIcon} iconHref="/" />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md card-light p-6">
          <CoachOnboardingFlow />
        </div>
      </div>
    </main>
  );
}
