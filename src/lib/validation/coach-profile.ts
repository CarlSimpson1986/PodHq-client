import { z } from "zod";
import { GOALS, EXPERIENCE_LEVELS, FOOD_PREFERENCES, NUTRITION_TRACKING_MODES, DAILY_ACTIVITY_LEVELS } from "@/lib/coach/types";

// weightKg/heightCm/age are required, not optional — Mifflin-St Jeor BMR
// genuinely needs all three plus gender (already on `members` from the
// access flow). Letting a member skip these would mean asking again when
// nutrition ships, defeating the point of collecting everything in one
// onboarding pass. Body fat % isn't needed (that's only for Katch-McArdle,
// a different formula). dailyActivityLevel is required too (2026-08-29) —
// occupational activity, a separate axis from sessionsPerWeek (that's for
// training-block programming, not TDEE — Carl's own call).
export const coachProfileSchema = z.object({
  goal: z.enum(GOALS),
  experienceLevel: z.enum(EXPERIENCE_LEVELS),
  injuries: z.string().trim().max(500).optional().or(z.literal("")),
  sessionsPerWeek: z.number().int().min(1).max(6),
  // Optional since 2026-12-13: the trial's "Just the essentials" setup
  // skips body stats and activity. Without all four, nutrition targets are
  // simply not computed (computeNutritionTargets returns null).
  weightKg: z.number().positive().max(400).optional(),
  heightCm: z.number().positive().max(250).optional(),
  age: z.number().int().min(13).max(100).optional(),
  dailyActivityLevel: z.enum(DAILY_ACTIVITY_LEVELS).optional(),
  mealCountPreference: z.number().int().min(1).max(8).optional(),
  foodAllergies: z.string().trim().max(500).optional().or(z.literal("")),
  foodPreferences: z.enum(FOOD_PREFERENCES).optional(),
  nutritionTrackingMode: z.enum(NUTRITION_TRACKING_MODES).optional(),
  // Optional here, not required — this schema is shared by onboarding
  // (which must collect real consent, gated by its own checkbox) and the
  // profile *edit* form for a returning member who already consented at
  // onboarding and has no reason to be asked again. The route enforces
  // "must be true" only when the member hasn't already accepted (see
  // api/member/coach-profile/route.ts) — a bare zod shape can't see
  // member state, so that check has to live there, not here. Found
  // 2026-09-07: the edit form never sent this field at all, and the
  // schema's old `z.literal(true)` made every edit-form save 400.
  agreedToPrivacy: z.boolean().optional(),
});
