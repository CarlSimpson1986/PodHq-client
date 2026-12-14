import { redirect } from "next/navigation";
import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, hasPremium, hasAcceptedPrivacyPolicy, getNextUpcomingBooking } from "@/lib/data/member";
import { getCoachProfile } from "@/lib/coach/coach-profile";
import { getExercisePerformanceHistory } from "@/lib/coach/exercise-performance";
import { getWeeklyConsistency } from "@/lib/coach/consistency";
import { getLastCompletedSessionDetail } from "@/lib/coach/exercise-performance";
import { getBlockWorkoutPreview } from "@/lib/coach/training-block-preview";
import { getLastCheckIn } from "@/lib/coach/check-ins";
import { getCheckInDueState } from "@/lib/coach/checkin-state";
import { getCoachConversation } from "@/lib/coach/coach-conversations";
import { NoMemberProfile } from "@/components/no-member-profile";
import { BlockWorkoutPreview } from "@/components/block-workout-preview";
import { PageHero } from "@/components/page-hero";
import { MemberBottomNav } from "@/components/member-bottom-nav";
import { ExerciseProgressPicker } from "@/components/exercise-progress-picker";
import { LastSessionCard } from "@/components/last-session-card";
import { ConsistencyChart } from "@/components/consistency-chart";
import { TrainingBlockView } from "@/components/training-block-view";
import { PodCoachBubble } from "@/components/pod-coach-bubble";
import { CoachTourContinuation } from "@/components/coach-tour-continuation";

// Moved from /coach/training (2026-08-25 redesign — flat top-level tabs,
// see ROADMAP.md). Functional change from the old page: the exercise
// progress section now uses a dropdown-driven single chart
// (ExerciseProgressPicker) instead of the all-exercises-stacked accordion,
// and a real "last session" card with per-set RPE badges (using the real
// 1-5 RPE_SCALE, not a 1-10 scale) — neither existed before this redesign.
export default async function TrainingPage() {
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
    redirect("/dashboard");
  }

  const coachProfile = await getCoachProfile(member.id);
  if (!coachProfile) {
    redirect("/coach-onboarding");
  }

  const [upcomingBooking, performanceHistory, consistency, lastSession, blockPreview, lastCheckIn, conversation] = await Promise.all([
    getNextUpcomingBooking(member.id),
    getExercisePerformanceHistory(member.id),
    getWeeklyConsistency(member.id),
    getLastCompletedSessionDetail(member.id),
    getBlockWorkoutPreview(member.id, member.gym),
    getLastCheckIn(member.id),
    getCoachConversation(member.id),
  ]);
  const checkInState = getCheckInDueState(coachProfile, lastCheckIn, new Date());

  // With no booking, the workout preview moves up under "Next session"
  // (2026-12-14) so a new member sees what's waiting for them if they book.
  const workoutsSection = blockPreview && (
            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your workouts</p>
              {blockPreview.templates.length === 0 ? (
                <div className="card-light p-5">
                  <p className="text-sm text-card-light-muted">
                    Not enough exercises available to build a preview right now — this will fill in once you book a session.
                  </p>
                </div>
              ) : (
                <BlockWorkoutPreview
                  templates={blockPreview.templates}
                  repsTarget={blockPreview.repsTarget}
                  nextLetter={blockPreview.nextLetter}
                  blockType={blockPreview.blockType}
                />
              )}
            </section>
  );

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <PageHero title="Training" subtitle="Your progress" />
      <div className="flex-1 space-y-6 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md space-y-6">
          <section id="tour-coach-training-next">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Next session</p>
            {upcomingBooking ? (
              <Link href={`/workout/${upcomingBooking.id}`} prefetch={false} className="card-light block p-5">
                <p className="text-sm font-semibold">Your personalised workout is ready.</p>
                <p className="mt-1 text-sm text-card-light-muted">View my workout →</p>
              </Link>
            ) : (
              <Link href="/book" prefetch={false} className="card-light block p-5">
                <p className="text-sm font-semibold">No session booked yet</p>
                <p className="mt-1 text-sm text-card-light-muted">Book a session and the workout below will be waiting for you →</p>
              </Link>
            )}
            <Link href="/workout/start" prefetch={false} className="card-light mt-3 block p-5">
              <p className="text-sm font-semibold">Training somewhere else today?</p>
              <p className="mt-1 text-sm text-card-light-muted">Start a home or outdoor workout →</p>
            </Link>
          </section>

          {!upcomingBooking && workoutsSection}

          <section>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Last session</p>
            <LastSessionCard session={lastSession} />
          </section>

          <section>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Progress</p>
            {performanceHistory.length === 0 ? (
              <p className="text-sm text-muted-foreground">Complete a few sessions to see your progress here.</p>
            ) : (
              <ExerciseProgressPicker performanceHistory={performanceHistory} />
            )}
          </section>

          <section id="tour-coach-training-block">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Current training block</p>
            <div className="card-light">
              <TrainingBlockView />
            </div>
          </section>

          {upcomingBooking && workoutsSection}

          <section id="tour-coach-training-consistency">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Consistency</p>
            <div className="card-light">
              <ConsistencyChart weeks={consistency} targetPerWeek={coachProfile.sessions_per_week} />
            </div>
          </section>
        </div>
      </div>
      <PodCoachBubble
        checkInState={checkInState}
        initialMessages={conversation.map((m) => ({ role: m.role, content: m.content }))}
        hasAcceptedPrivacyPolicy={hasAcceptedPrivacyPolicy(member)}
      />
      <CoachTourContinuation path="/training" />
      <MemberBottomNav />
    </main>
  );
}
