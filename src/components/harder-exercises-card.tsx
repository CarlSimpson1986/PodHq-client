"use client";

import { useState } from "react";
import { HARDER_CATEGORIES, HARDER_CATEGORY_LABELS, type HarderCategory } from "@/lib/coach/exercise-catalog";

const buttonClass =
  "w-full rounded-lg bg-card-light-foreground px-4 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50";

// Harder exercises by category (2026-12-13). Beginners don't get moves that
// are risky to learn alone (MIN_LEVEL_BY_KEY); this lets a beginner who
// already knows, say, the barbell lifts add them back. Intermediate and
// advanced members already have every category, so the card isn't shown.
export function HarderExercisesCard({ initial }: { initial: HarderCategory[] }) {
  const [saved, setSaved] = useState<HarderCategory[]>(initial);
  const [ticked, setTicked] = useState<Set<HarderCategory>>(new Set(initial));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changed = HARDER_CATEGORIES.some((c) => ticked.has(c) !== saved.includes(c));
  const addingAny = HARDER_CATEGORIES.some((c) => ticked.has(c) && !saved.includes(c));

  function toggle(category: HarderCategory) {
    setMessage(null);
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    setMessage(null);
    const categories = HARDER_CATEGORIES.filter((c) => ticked.has(c));
    try {
      const res = await fetch("/api/member/coach/harder-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categories }),
      });
      const body = await res.json();
      if (body.status !== "ok") {
        setError(body.message ?? "Something went wrong.");
        return;
      }
      setSaved(categories);
      setMessage("Saved. Your next workout will be rebuilt to match.");
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 card-light p-6">
      <div>
        <p className="text-lg font-semibold">Harder exercises</p>
        <p className="mt-1 text-sm text-card-light-muted">
          As a beginner, Pod Coach leaves out moves that are risky to learn without a coach in the room. Tick any you
          already know how to do safely and we&apos;ll add them to your workouts.
        </p>
      </div>
      <fieldset className="space-y-2">
        <legend className="sr-only">Harder exercise categories</legend>
        {HARDER_CATEGORIES.map((category) => (
          <label key={category} className="flex items-start gap-3 rounded-lg border border-card-light-border px-4 py-3 text-sm">
            <input type="checkbox" checked={ticked.has(category)} onChange={() => toggle(category)} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <span className="block font-medium">{HARDER_CATEGORY_LABELS[category].label}</span>
              <span className="block text-card-light-muted">{HARDER_CATEGORY_LABELS[category].description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {addingAny && (
        <div className="rounded-lg border border-warning/50 p-4 text-sm">
          Only add these if you&apos;ve been taught them and done them before. There&apos;s no one in the pod to spot
          you, so start light and stop if anything hurts.
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {message && <p className="text-sm text-card-light-muted">{message}</p>}
      <button type="button" disabled={!changed || saving} onClick={save} className={buttonClass}>
        {saving ? "Saving..." : "Save"}
      </button>
    </div>
  );
}
