"use client";

import { useState, type ComponentType } from "react";
import { ChatBubbleIcon, DumbbellIcon, FlagIcon, HeartPulseIcon, TrophyIcon } from "@/components/icons";
import type { OnboardingMode } from "@/components/coach-onboarding-form";

// Shown first after "Start my free trial" (2026-12-13, Carl: show them
// what Premium does before asking for weight and goals). A self-contained
// set of cards rather than the interactive Coach tour, which needs a coach
// profile to have anything to point at; that tour still runs on the real
// Dashboard after setup. Icons for now; screenshots of a test member can
// replace them later.

interface Slide {
  icon: ComponentType<{ className?: string }>;
  title: string;
  body: string;
}

const SLIDES: Slide[] = [
  {
    icon: DumbbellIcon,
    title: "Workouts built for you",
    body: "Each session is written around your goal, your experience and any injuries, and the weights move up as you get stronger.",
  },
  {
    icon: TrophyIcon,
    title: "Track every session",
    body: "Log your sets as you train, look back at your history and watch your lifts improve week by week.",
  },
  {
    icon: HeartPulseIcon,
    title: "Nutrition that fits",
    body: "Daily calorie and protein targets, a simple food log and meal ideas that match how you like to eat.",
  },
  {
    icon: ChatBubbleIcon,
    title: "Pod Coach, any time",
    body: "Ask about training, food or recovery and get answers that know your plan.",
  },
  {
    icon: FlagIcon,
    title: "Your Sunday check-in",
    body: "A quick weekly check-in to look back on your week and set up the next one.",
  },
];

const primaryButton =
  "w-full rounded-lg bg-card-light-foreground px-4 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90";
const secondaryButton =
  "w-full rounded-lg border border-card-light-border px-4 py-3 text-left text-card-light-foreground hover:bg-card-border/10";

// startAtSetup: coming Back from the form lands on the setup choice, not
// card 1 of the walkthrough they've already seen.
export function PremiumWalkthrough({ onChoose, startAtSetup = false }: { onChoose: (mode: OnboardingMode) => void; startAtSetup?: boolean }) {
  // SLIDES.length = the final "Let's get you set up" card.
  const [index, setIndex] = useState(startAtSetup ? SLIDES.length : 0);
  const onChoice = index === SLIDES.length;

  if (onChoice) {
    return (
      <div>
        <h2 className="text-xl font-semibold">Let&apos;s get you set up</h2>
        <p className="mt-1 text-sm text-card-light-muted">Your 10 free days start when you finish.</p>
        <div className="mt-6 space-y-3">
          <button type="button" onClick={() => onChoose("full")} className={secondaryButton}>
            <span className="block text-sm font-semibold">Personalise it</span>
            <span className="block text-xs text-card-light-muted">
              About 2 minutes. Adds your body stats and diet for daily nutrition targets.
            </span>
          </button>
          <button type="button" onClick={() => onChoose("essentials")} className={secondaryButton}>
            <span className="block text-sm font-semibold">Just the essentials</span>
            <span className="block text-xs text-card-light-muted">
              About 30 seconds. Start tracking your workouts now, and add your body stats later for nutrition targets.
            </span>
          </button>
        </div>
        <button type="button" onClick={() => setIndex(SLIDES.length - 1)} className="mt-4 text-sm font-medium text-card-light-muted">
          Back
        </button>
      </div>
    );
  }

  const slide = SLIDES[index];
  const Icon = slide.icon;
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-card-light-muted">What you get with Premium</p>
        <button type="button" onClick={() => setIndex(SLIDES.length)} className="text-sm font-medium text-card-light-muted">
          Skip
        </button>
      </div>
      <div className="mt-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/20 text-accent-foreground">
        <Icon className="h-8 w-8" />
      </div>
      <h2 className="mt-6 text-xl font-semibold">{slide.title}</h2>
      <p className="mt-2 min-h-[3.75rem] text-sm text-card-light-muted">{slide.body}</p>
      <div className="mt-8 flex justify-center gap-1.5" aria-label={`Card ${index + 1} of ${SLIDES.length}`}>
        {SLIDES.map((s, i) => (
          <span key={s.title} className={`h-1.5 rounded-full ${i === index ? "w-6 bg-accent" : "w-1.5 bg-card-light-muted/30"}`} />
        ))}
      </div>
      <div className="mt-6 flex gap-3">
        {index > 0 && (
          <button
            type="button"
            onClick={() => setIndex((i) => i - 1)}
            className="rounded-lg border border-card-light-border px-4 py-3 text-sm font-semibold text-card-light-foreground"
          >
            Back
          </button>
        )}
        <button type="button" onClick={() => setIndex((i) => i + 1)} className={primaryButton}>
          {index === SLIDES.length - 1 ? "Let's get started" : "Next"}
        </button>
      </div>
    </div>
  );
}
