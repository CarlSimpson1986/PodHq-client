import type { CatalogExercise } from "@/lib/coach/exercise-catalog";

// Exercises added after launch, each gated on Carl reading its safety tip —
// same `reviewed` gate as calisthenics-catalog.ts. Both below approved by
// Carl 2026-12-13.
// reviewed: false keeps an entry out of EXERCISE_CATALOG (generation,
// pickers, swaps) while still listing it for podHq's video upload.
//
// First pair: chest and back moves with no bench, so a dumbbells-only home
// kit still gets a full-body session (every other dumbbell chest/back move
// needs a bench — see NEEDS_BENCH_KEYS).
export type ReviewableExercise = CatalogExercise & { reviewed: boolean };

export const NEW_EXERCISES: ReviewableExercise[] = [
  {
    key: "dumbbell_floor_press",
    name: "Dumbbell Floor Press",
    muscleGroup: "chest",
    avoidIfInjury: ["shoulders", "elbow", "wrist"],
    safetyTip:
      "Lie on your back with knees bent and feet flat. Lower the dumbbells until your upper arms touch the floor lightly — don't bounce them — keeping your elbows about 45° from your sides and wrists stacked over your elbows.",
    isCompound: true,
    isConditioning: false,
    requiredEquipment: "dumbbells",
    reviewed: true,
  },
  {
    key: "dumbbell_bent_over_row",
    name: "Dumbbell Bent-Over Row",
    muscleGroup: "back",
    avoidIfInjury: ["back", "shoulders", "elbow"],
    safetyTip:
      "Hinge forward from the hips with soft knees and a flat back — not rounded. Pull both dumbbells towards your hips, squeezing your shoulder blades, and lower under control without jerking your torso up.",
    isCompound: true,
    isConditioning: false,
    requiredEquipment: "dumbbells",
    reviewed: true,
  },
];
