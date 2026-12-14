import { redirect } from "next/navigation";
import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, hasPremium, isAccessComplete } from "@/lib/data/member";
import { getCoachProfile } from "@/lib/coach/coach-profile";
import { getBlockWorkoutPreview } from "@/lib/coach/training-block-preview";
import { NoMemberProfile } from "@/components/no-member-profile";
import { PageHero } from "@/components/page-hero";
import { BlockWorkoutPreview } from "@/components/block-workout-preview";
import { HomeIcon } from "@/components/icons";
import { firstName } from "@/lib/names";

// Shown straight after Pod Coach setup (2026-12-14, Carl: "hand hold
// them"). A new trial member with no booking used to land on a Training
// page that only said "book a session", with nothing explaining how a pod
// session works. This walks them through it step by step, shows the
// workout Pod Coach has planned, and offers a home workout or the coach
// chat for anyone who can't get to the pod yet.
function formatLongDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/London",
  });
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

interface Step {
  title: string;
  body: string;
}

export default async function GettingStartedPage() {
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

  const preview = await getBlockWorkoutPreview(member.id, member.gym);
  const firstWorkout = preview?.templates.find((t) => t.letter === preview.nextLetter) ?? preview?.templates[0] ?? null;

  const steps: Step[] = [
    {
      title: "Book a pod session",
      body: "Tap Book my first session below and pick a time. Pod Coach writes your workout before you arrive.",
    },
    ...(isAccessComplete(member)
      ? []
      : [
          {
            title: "Fill in your Access details",
            body: "Go to Profile → Access and add your mobile number, address and waiver. The door won't open until this is done.",
          },
        ]),
    {
      title: "Open the door from the app",
      body: "Turn on Location Services for the app. When you arrive, go to Bookings and tap Unlock.",
    },
    {
      title: "Follow your workout and log each set",
      body: "Open your workout from the Training tab. After each set, tap how hard it felt. Pod Coach uses that to set next time's weights.",
    },
  ];

  return (
    <main className="flex min-h-full flex-1 flex-col pb-10">
      <PageHero
        title={`You're all set, ${capitalise(firstName(member.name) ?? "there")}`}
        subtitle={member.trial_expires_at ? `Your free trial runs until ${formatLongDate(member.trial_expires_at)}` : "Here's how to get going"}
        icon={HomeIcon}
        iconHref="/dashboard"
      />
      <div className="flex-1 space-y-8 px-6 pt-8">
        <div className="mx-auto w-full max-w-md space-y-8">
          <section>
            <h2 className="text-lg font-semibold text-foreground">Your first pod session, step by step</h2>
            <ol className="mt-4 space-y-3">
              {steps.map((step, i) => (
                <li key={step.title} className="card-light flex gap-4 p-4">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-card-light-foreground text-sm font-semibold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{step.title}</p>
                    <p className="mt-1 text-sm text-card-light-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link
              href="/book"
              prefetch={false}
              className="mt-4 block rounded-xl bg-accent px-4 py-3 text-center text-base font-semibold text-accent-foreground"
            >
              Book my first session
            </Link>
          </section>

          {firstWorkout && preview && (
            <section>
              <h2 className="text-lg font-semibold text-foreground">Your first pod workout</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Here&apos;s what Pod Coach has planned. Tap Watch to see how each one is done. Weights are set on the day.
              </p>
              <div className="mt-4">
                <BlockWorkoutPreview
                  templates={[firstWorkout]}
                  repsTarget={preview.repsTarget}
                  nextLetter={firstWorkout.letter}
                  blockType={preview.blockType}
                />
              </div>
            </section>
          )}

          <section>
            <h2 className="text-lg font-semibold text-foreground">Can&apos;t get to the pod yet?</h2>
            <div className="mt-4 space-y-3">
              <Link href="/workout/start" prefetch={false} className="card-light block p-5">
                <p className="text-sm font-semibold">Train at home or outdoors today</p>
                <p className="mt-1 text-sm text-card-light-muted">
                  Tell Pod Coach what kit you&apos;ve got, even if it&apos;s none, and it builds a workout for you →
                </p>
              </Link>
              <Link href="/dashboard" prefetch={false} className="card-light block p-5">
                <p className="text-sm font-semibold">Ask Pod Coach anything</p>
                <p className="mt-1 text-sm text-card-light-muted">
                  Training, food or recovery. Pod Coach is waiting on your Dashboard and can show you around the app →
                </p>
              </Link>
            </div>
          </section>

          <Link href="/dashboard" prefetch={false} className="block pb-6 text-center text-sm font-semibold text-muted-foreground underline">
            Go to my Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
