import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { getRewardsSummary } from "@/lib/rewards/rewards-summary";
import { VISITS_PER_REWARD, visitCardMessage } from "@/lib/rewards/visit-card";
import { VisitStamps } from "@/components/rewards-card";
import { NoMemberProfile } from "@/components/no-member-profile";
import { PageHero } from "@/components/page-hero";
import { BottomNav } from "@/components/bottom-nav";
import { HomeIcon } from "@/components/icons";

// Rewards (2026-12-17): the visit card. Every 10 visits adds a free
// session credit automatically (src/lib/rewards/award.ts).

function formatVisitDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function formatInstant(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
}

export default async function RewardsPage() {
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

  const summary = await getRewardsSummary(member);

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <PageHero title="Rewards" subtitle={`A free session every ${VISITS_PER_REWARD} visits`} icon={HomeIcon} iconHref="/" />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md space-y-6">
          {summary.status === "unavailable" ? (
            <div className="card-light p-5">
              <p className="text-sm font-semibold">Rewards aren&apos;t available on this account</p>
              <p className="mt-1 text-sm text-card-light-muted">
                {summary.reason === "gym_opted_out"
                  ? `${member.gym} isn't taking part in My Fit Pod Rewards.`
                  : "Staff accounts don't collect visits."}
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-card-light-foreground p-6 text-white">
                <p className="text-xs font-semibold uppercase tracking-wide opacity-80">Your visit card</p>
                <p className="mt-1 text-4xl font-semibold">
                  {summary.card.onCard} <span className="text-lg font-normal opacity-80">of {VISITS_PER_REWARD} visits</span>
                </p>
                <VisitStamps filled={summary.card.onCard} dark className="mt-4" />
                <p className="mt-3 text-sm opacity-90">{visitCardMessage(summary.card)}</p>
                {summary.card.earned > 0 && (
                  <p className="mt-1 text-sm opacity-90">
                    Free sessions earned so far: <strong>{summary.card.earned}</strong>
                  </p>
                )}
              </div>

              <section>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">How it works</h2>
                <div className="card-light space-y-2 p-4 text-sm">
                  <p>Each day you unlock a pod or recovery room counts as one visit (one a day).</p>
                  <p>
                    After every {VISITS_PER_REWARD} visits, a free session credit is added to your account automatically. Use it when you
                    book, just like a credit you&apos;ve bought. Then your card starts again.
                  </p>
                  <p className="text-card-light-muted">Visits can take up to 10 minutes to appear.</p>
                </div>
              </section>

              {summary.rewardDates.length > 0 && (
                <section>
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Free sessions earned</h2>
                  <div className="card-light divide-y divide-card-light-border">
                    {summary.rewardDates.map((iso) => (
                      <div key={iso} className="flex items-center justify-between gap-4 p-4 text-sm">
                        <span>Free session credit</span>
                        <span className="flex-none text-card-light-muted">{formatInstant(iso)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recent visits</h2>
                {summary.recentVisits.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Your visits will appear here after you unlock the door.</p>
                ) : (
                  <div className="card-light divide-y divide-card-light-border">
                    {summary.recentVisits.map((day) => (
                      <div key={day} className="p-4 text-sm">
                        {formatVisitDay(day)}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
      <BottomNav />
    </main>
  );
}
