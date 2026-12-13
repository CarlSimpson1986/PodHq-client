import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, hasPremium, getNextUpcomingBooking } from "@/lib/data/member";
import { getCoachProfile } from "@/lib/coach/coach-profile";
import { canChooseHarder } from "@/lib/coach/generate-workout";
import { NoMemberProfile } from "@/components/no-member-profile";
import { PageHero } from "@/components/page-hero";
import { HomeIcon } from "@/components/icons";
import { StartWorkoutView } from "@/components/start-workout-view";
import { CALISTHENICS_EXERCISES } from "@/lib/coach/calisthenics-catalog";

// "Start a workout" (2026-12-13, "track any workout"): pick where you're
// training. At the pod, the workout comes with your booking; anywhere else,
// tell us your kit and Pod Coach builds a session around it.
export default async function StartWorkoutPage() {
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

  if (!(await hasPremium(member))) {
    redirect("/");
  }

  const coachProfile = await getCoachProfile(member.id);
  if (!coachProfile) {
    redirect("/coach-onboarding");
  }

  const upcomingBooking = await getNextUpcomingBooking(member.id);
  // Until the calisthenics library's safety tips are reviewed, a no-kit
  // session would only contain a plank or two, so it isn't offered yet.
  const bodyweightReady = CALISTHENICS_EXERCISES.some((e) => e.reviewed);

  return (
    <main className="flex min-h-full flex-1 flex-col">
      <PageHero title="Start a workout" subtitle="Train anywhere, track everything" icon={HomeIcon} iconHref="/" />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md card-light p-6">
          <StartWorkoutView upcomingBookingId={upcomingBooking?.id ?? null} savedEquipment={coachProfile.home_equipment} bodyweightReady={bodyweightReady} canGoHarder={canChooseHarder(coachProfile)} />
        </div>
      </div>
    </main>
  );
}
