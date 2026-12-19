import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import {
  getMemberByAuthUserId,
  getTotalCreditBalance,
  getActiveMembership,
  getNextUpcomingBooking,
  getPodResourcesForGym,
  getPodResourceById,
  isAccessComplete,
} from "@/lib/data/member";
import { AppLockPrompt } from "@/components/app-lock-prompt";
import { AppUpdateBanner } from "@/components/app-update-banner";
import { APP_LOCK_COOKIE } from "@/lib/app-lock/state";
import { NoMemberProfile } from "@/components/no-member-profile";
import { BottomNav } from "@/components/bottom-nav";
import { firstName } from "@/lib/names";
import { UpcomingSessionCard } from "@/components/upcoming-session-card";
import { OnboardingTour } from "@/components/onboarding-tour";
import { AICoachSection } from "@/components/ai-coach-section";
import { isTrialBlockedForMember } from "@/lib/gym";
import { TodaysMissionCard } from "@/components/todays-mission-card";
import { MemberHabitCard } from "@/components/member-habit-card";
import { getCoachHomeState } from "@/lib/coach/trial-state";
import { getTodaysMission } from "@/lib/coach/todays-mission";
import { getActiveHabits, getTodayProgress } from "@/lib/coach/daily-habits";
import { getRecentCheckIns } from "@/lib/coach/check-ins";
import { computeHabitStreak } from "@/lib/coach/habit-streak";
import { computeHabitFollowThrough } from "@/lib/coach/habit-follow-through";
import { UsersIcon, IdCardIcon, CalendarIcon } from "@/components/icons";
import { CommunityCard } from "@/components/community-card";
import { RewardsHeader } from "@/components/rewards-card";
import { getRewardsSummary } from "@/lib/rewards/rewards-summary";
import { getCommunitySummary } from "@/lib/community";

export default async function HomePage() {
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

  const [credits, membership, upcomingBooking, resources, communitySummary, rewardsSummary] = await Promise.all([
    getTotalCreditBalance(member.id),
    getActiveMembership(member.id),
    getNextUpcomingBooking(member.id),
    getPodResourcesForGym(member.gym),
    getCommunitySummary(member.id, member.gym, member.leaderboard_opt_in),
    getRewardsSummary(member),
  ]);

  // A cross-gym booking's resource isn't in the home gym's list — looked
  // up directly so its own door setup (e.g. Hove's main door) still shows.
  const upcomingResource = upcomingBooking
    ? (resources.find((r) => r.id === upcomingBooking.resource_id) ?? (await getPodResourceById(upcomingBooking.resource_id)))
    : null;

  const appLockOn = (await cookies()).has(APP_LOCK_COOKIE);
  const coachState = getCoachHomeState(member, membership);
  const showTodaysMission = coachState.kind === "trial_active" || coachState.kind === "subscriber";

  const [mission, habits, habitProgress] = showTodaysMission
    ? await Promise.all([getTodaysMission(member.id, member.gym, member.gender), getActiveHabits(member.id), getTodayProgress(member.id)])
    : [null, [], new Map<number, number>()];
  const habitsWithProgress = habits.map((h) => ({ ...h, todayCount: habitProgress.get(h.id) ?? 0 }));

  // Check-in feedback on the Home dashboard (2026-08-30) — the weekly
  // check-in's habit/streak used to only ever surface on /coach, a tab a
  // member has to specifically go looking for. Same premium/trial gate as
  // the rest of the AI Coach content on this page. The coach's own
  // narrative response (CoachResponseCard, "Your coach") was dropped
  // 2026-09-03 (Carl: not required) — Pod Coach's own chat bubble already
  // covers that ground.
  const recentCheckIns = showTodaysMission ? await getRecentCheckIns(member.id) : [];
  const currentHabit = recentCheckIns[0]?.habit ?? null;
  const habitStreak = computeHabitStreak(recentCheckIns);
  const followThrough = computeHabitFollowThrough(recentCheckIns);

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <div id="tour-greeting" className="bg-card px-6 pb-8 pt-12 sm:pt-16">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-2xl font-semibold text-foreground">Hello, {firstName(member.name) ?? "there"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{member.gym}</p>
          {rewardsSummary.status === "active" && <RewardsHeader card={rewardsSummary.card} />}
        </div>
      </div>

      <div className="flex-1 space-y-4 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md space-y-4">
          <AppUpdateBanner />

          {/* Not during a new member's guided tour, which covers this page. */}
          {!appLockOn && member.tour_completed_at !== null && <AppLockPrompt />}

          <AICoachSection state={coachState} offerTrial={!isTrialBlockedForMember(member.gym, member)} />

          {showTodaysMission && (
            <MemberHabitCard habit={currentHabit} streakWeeks={habitStreak} followThrough={followThrough} />
          )}

          {showTodaysMission && mission && <TodaysMissionCard mission={mission} initialHabits={habitsWithProgress} />}

          {!membership && (
            <div className="card-light flex flex-col items-center border-2 border-card-light-foreground p-5 text-center">
              <IdCardIcon className="h-6 w-6 text-card-light-foreground" />
              <p className="mt-2 text-base font-semibold">Get Your Membership</p>
              <p className="mt-1 text-sm text-card-light-muted">Get started with a monthly credit allowance.</p>
              <Link
                href="/buy-membership"
                className="mt-3 inline-block rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Get Membership
              </Link>
            </div>
          )}

          <div id="tour-session-card">
            {upcomingBooking ? (
              <UpcomingSessionCard
                booking={upcomingBooking}
                accessComplete={isAccessComplete(member)}
                slotDurationMinutes={upcomingResource?.slotDurationMinutes ?? 60}
                openHour={upcomingResource?.openHour}
                requiresLocation={upcomingResource?.requiresLocation ?? true}
                entranceRoomLabel={upcomingResource?.hasEntranceDoor ? upcomingResource.label : null}
                memberFirstName={firstName(member.name)}
              />
            ) : (
              <div className="card-light flex flex-col items-center p-5 text-center">
                <CalendarIcon className="h-6 w-6 text-card-light-foreground" />
                <p className="mt-2 text-base font-semibold">No upcoming sessions</p>
                <p className="mt-1 text-sm text-card-light-muted">Book a session to set your goals in motion.</p>
                <Link
                  href="/book"
                  className="mt-3 inline-block rounded-lg border border-card-light-border px-4 py-2 text-sm font-semibold text-card-light-foreground hover:bg-card-light-foreground hover:text-white"
                >
                  Book Session
                </Link>
              </div>
            )}
          </div>

          <CommunityCard id="tour-leaderboard" summary={communitySummary} />

          <Link
            id="tour-find-professional"
            href="/professionals"
            prefetch={false}
            className="card-light flex flex-col items-center p-5 text-center"
          >
            <UsersIcon className="h-6 w-6 text-card-light-foreground" />
            <p className="mt-2 text-base font-semibold">Find a professional</p>
            <p className="mt-1 text-sm text-card-light-muted">Browse personal trainers at your gym and get in touch.</p>
          </Link>

          {/* Floored at 0 for display only — the real (possibly negative)
              balance still gates booking server-side. A genuinely negative
              balance is a known, legitimate state (e.g. a refund clawing
              back a purchase whose credit was already spent), but showing
              a bare negative number to a member with no explanation reads
              as broken rather than "you have none left." Found live
              2026-09-08. */}
          <p id="tour-credits" className="text-center text-sm text-muted-foreground">{Math.max(credits, 0)} credits available</p>
        </div>
      </div>
      <OnboardingTour tourCompletedAt={member.tour_completed_at} memberName={member.name} gym={member.gym} />
      <BottomNav />
    </main>
  );
}
