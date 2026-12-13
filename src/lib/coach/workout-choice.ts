import type { z } from "zod";
import type { generateWorkoutSchema } from "@/lib/validation/workout";
import type { WorkoutChoice } from "@/lib/coach/workout-session";

// Maps a validated generate/change-mode request body to the WorkoutChoice
// the session generator takes. Shared by both routes (it was a copy in
// each). The schema's refines guarantee each mode's own fields are present.
export function toWorkoutChoice(data: z.infer<typeof generateWorkoutSchema>): WorkoutChoice {
  return { ...modeChoice(data), harder: data.harder === true };
}

function modeChoice(data: z.infer<typeof generateWorkoutSchema>): WorkoutChoice {
  switch (data.mode) {
    case "focus":
      return { mode: "focus", focusMuscleGroups: data.focusMuscleGroups! };
    case "custom":
      return { mode: "custom", customExerciseKeys: data.customExerciseKeys!, customExerciseRests: data.customExerciseRests };
    case "custom-amrap":
      return { mode: "custom-amrap", timeCapSeconds: data.timeCapSeconds!, exercises: data.amrapExercises! };
    case "custom-rft":
      return { mode: "custom-rft", targetRounds: data.targetRounds!, timeCapSeconds: data.timeCapSeconds!, exercises: data.amrapExercises! };
    case "custom-hiit":
      return {
        mode: "custom-hiit",
        workSeconds: data.workSeconds!,
        restSeconds: data.restSeconds!,
        rounds: data.targetRounds!,
        restBetweenRoundsSeconds: data.restBetweenRoundsSeconds!,
        exerciseKeys: data.hiitExerciseKeys!,
      };
    default:
      return { mode: "default" };
  }
}
