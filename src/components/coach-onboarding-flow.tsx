"use client";

import { useState } from "react";
import { PremiumWalkthrough } from "@/components/premium-walkthrough";
import { CoachOnboardingForm, type OnboardingMode } from "@/components/coach-onboarding-form";

// Trial setup order (2026-12-13): the Premium walkthrough first, then the
// member picks a setup path, then the form for that path. The 10-day clock
// starts when the form is saved (api/member/coach-profile).
export function CoachOnboardingFlow() {
  const [mode, setMode] = useState<OnboardingMode | null>(null);
  const [seenWalkthrough, setSeenWalkthrough] = useState(false);

  if (!mode) {
    return <PremiumWalkthrough onChoose={setMode} startAtSetup={seenWalkthrough} />;
  }
  // key: switching path restarts the form at its first question.
  return (
    <CoachOnboardingForm
      key={mode}
      mode={mode}
      onBack={() => {
        setSeenWalkthrough(true);
        setMode(null);
      }}
    />
  );
}
