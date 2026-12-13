"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EQUIPMENT_LABELS } from "@/lib/coach/equipment-labels";
import type { HomeKitType } from "@/lib/coach/types";

const primaryButton =
  "w-full rounded-lg bg-card-light-foreground px-4 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50";
const optionButton =
  "block w-full rounded-lg border border-card-light-border px-4 py-4 text-left transition-colors hover:bg-card-light-border/40";

// "Where are you training?" then, for anywhere but the pod, "what have you
// got with you?" (2026-12-13, "track any workout"). The kit list is
// remembered (coach_profiles.home_equipment) and pre-ticked next time.
export function StartWorkoutView({
  upcomingBookingId,
  savedEquipment,
  bodyweightReady,
  canGoHarder = false,
}: {
  upcomingBookingId: number | null;
  savedEquipment: HomeKitType[] | null;
  // False until reviewed calisthenics exercises exist: no-kit sessions
  // aren't offered before then (they'd be a plank or two).
  bodyweightReady: boolean;
  // A beginner with harder categories still locked: offers "Include harder
  // exercises" for this one workout (2026-12-13).
  canGoHarder?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"where" | "kit">("where");
  const [kit, setKit] = useState<Set<HomeKitType>>(new Set(savedEquipment ?? []));
  const [harder, setHarder] = useState(false);
  const [starting, setStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function toggle(item: HomeKitType) {
    setKit((current) => {
      const next = new Set(current);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      return next;
    });
  }

  async function start() {
    setStarting(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/member/workout/start-elsewhere", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ equipment: [...kit], harder }),
      });
      const body = await res.json();
      if (body.status !== "ok") {
        setErrorMessage(body.message === "coach_profile_missing" ? "Set up Pod Coach first." : "Couldn't start your workout. Try again.");
        setStarting(false);
        return;
      }
      router.push(`/workout/session/${body.sessionId}`);
    } catch {
      setErrorMessage("Couldn't start your workout. Try again.");
      setStarting(false);
    }
  }

  if (step === "where") {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Where are you training today?</h2>
        <Link href={upcomingBookingId ? `/workout/${upcomingBookingId}` : "/book"} prefetch={false} className={optionButton}>
          <span className="block text-sm font-semibold">At My Fit Pod</span>
          <span className="block text-xs text-card-light-muted">
            {upcomingBookingId ? "Your gym workout is ready for your next booking." : "Your gym workout comes with your booking. Book a session first."}
          </span>
        </Link>
        <button type="button" onClick={() => setStep("kit")} className={optionButton}>
          <span className="block text-sm font-semibold">Somewhere else</span>
          <span className="block text-xs text-card-light-muted">At home, in the park or away. Pod Coach builds a session around your kit.</span>
        </button>
        <p className="text-xs text-card-light-muted">
          Gym and home workouts each follow their own A/B/C plan, and both count towards your weekly target.
        </p>
      </div>
    );
  }

  const items = Object.keys(EQUIPMENT_LABELS) as HomeKitType[];

  return (
    <div className="space-y-5">
      <button type="button" onClick={() => setStep("where")} className="text-sm font-medium text-card-light-muted">
        ← Back
      </button>
      <div>
        <h2 className="text-xl font-semibold">What have you got with you?</h2>
        <p className="mt-1 text-sm text-card-light-muted">
          {bodyweightReady
            ? "Tick everything you can use. Nothing ticked means bodyweight only."
            : "Tick everything you can use. Bodyweight-only workouts are coming soon."}
        </p>
      </div>
      <fieldset className="space-y-2">
        <legend className="sr-only">Equipment</legend>
        {items.map((item) => (
          <label key={item} className="flex items-center gap-3 rounded-lg border border-card-light-border px-4 py-3 text-sm">
            <input type="checkbox" checked={kit.has(item)} onChange={() => toggle(item)} className="h-4 w-4" />
            {EQUIPMENT_LABELS[item]}
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-card-light-muted">We&apos;ll remember this for next time.</p>
      {canGoHarder && (
        <label className="flex items-start gap-3 rounded-lg border border-card-light-border px-4 py-3 text-sm">
          <input type="checkbox" checked={harder} onChange={(e) => setHarder(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="block font-medium">Include harder exercises</span>
            <span className="block text-card-light-muted">Just for this workout. Only if you know them already.</span>
          </span>
        </label>
      )}
      {errorMessage && <p className="text-sm text-danger">{errorMessage}</p>}
      <button type="button" disabled={starting || (kit.size === 0 && !bodyweightReady)} onClick={start} className={primaryButton}>
        {starting ? "Building your workout..." : kit.size === 0 ? "Start bodyweight workout" : "Start workout"}
      </button>
    </div>
  );
}
