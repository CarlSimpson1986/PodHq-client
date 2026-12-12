"use client";

import { useEffect, useRef } from "react";
import { playUnlockWelcome } from "@/lib/unlock-sound";

// Long enough for the chime (0.65s) + the 3.6s voice clip to finish.
const SHOW_MS = 4400;

// Full-screen "welcome" shown right after a door really unlocked (never
// on a failed attempt, and never before the request, so it adds no
// delay to the door itself). Auto-closes, or a tap closes it early;
// onDone then carries on with whatever the unlock flow did before
// (usually straight into the workout). Plays the chime + welcome clip
// (src/lib/unlock-sound.ts; the tap handler must prime it first). Animations are CSS-only and off
// under prefers-reduced-motion (globals.css, .unlock-welcome-*).
export function UnlockWelcome({ firstName, onDone }: { firstName: string | null; onDone: () => void }) {
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    onDoneRef.current();
  }

  useEffect(() => {
    playUnlockWelcome();
    const timer = setTimeout(finish, SHOW_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="assertive"
      onClick={finish}
      className="unlock-welcome-backdrop fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center bg-[#0a0a0b] px-8 text-center"
    >
      <div className="unlock-welcome-glow pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative mb-8 flex h-28 w-28 items-center justify-center">
        <span className="unlock-welcome-ring absolute inset-0 rounded-full border-2 border-accent" aria-hidden="true" />
        <span className="unlock-welcome-ring unlock-welcome-ring-delay absolute inset-0 rounded-full border-2 border-accent" aria-hidden="true" />
        <svg viewBox="0 0 64 64" className="relative h-16 w-16" aria-hidden="true">
          <path
            className="unlock-welcome-shackle"
            d="M20 30 V20 a12 12 0 0 1 24 0 V30"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <rect x="12" y="29" width="40" height="28" rx="6" fill="var(--accent)" />
          <circle cx="32" cy="41" r="4" fill="#0a0a0b" />
          <rect x="30.5" y="42" width="3" height="8" rx="1.5" fill="#0a0a0b" />
        </svg>
      </div>

      <p className="unlock-welcome-line1 relative text-3xl font-semibold text-white">
        Welcome{firstName ? `, ${firstName}` : ""}
      </p>
      <p className="unlock-welcome-line2 relative mt-3 text-lg text-accent">Have a good workout</p>
      <p className="unlock-welcome-line2 relative mt-10 text-xs text-white/40">Tap to continue</p>
    </div>
  );
}
