"use client";

import Model from "react-body-highlighter";
import type { Muscle } from "react-body-highlighter";
import { MUSCLE_LABELS } from "@/lib/coach/exercise-muscles";

// Front and back body diagram with the worked muscles in gold — the
// fallback for an exercise with no video, YouTube clip or photo
// (2026-12-13). Shows what to feel working; the safety tip covers form.
export function ExerciseMuscleDiagram({ name, muscles }: { name: string; muscles: Muscle[] }) {
  const data = [{ name, muscles }];
  const labels = [...new Set(muscles.map((m) => MUSCLE_LABELS[m]))];
  return (
    <div className="rounded-lg border border-card-light-border p-4">
      <div className="flex justify-center gap-6" role="img" aria-label={`Muscles worked: ${labels.join(", ")}`}>
        {(["anterior", "posterior"] as const).map((type) => (
          <Model key={type} type={type} data={data} bodyColor="#d4d7db" highlightedColors={["#c9a24b"]} style={{ width: "7rem" }} />
        ))}
      </div>
      <p className="mt-3 text-center text-sm text-card-light-muted">Muscles worked: {labels.join(", ")}</p>
    </div>
  );
}
