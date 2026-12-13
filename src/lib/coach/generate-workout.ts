import { EXERCISE_CATALOG, HARDER_CATEGORIES, HARDER_CATEGORY_BY_KEY, MIN_LEVEL_BY_KEY, NEEDS_BENCH_KEYS, isBodyweightExercise, type CatalogExercise, type MuscleGroup } from "@/lib/coach/exercise-catalog";
import { LADDER_ENTRY_RUNG, type LadderFamily } from "@/lib/coach/calisthenics-catalog";
import { prescribeBodyweight, type BodyweightHistoryEntry } from "@/lib/coach/bodyweight-progression";
import type { CoachProfile, ExerciseHistoryEntry, RecentSessionSummary, DurationFeedback } from "@/lib/coach/coach-profile";
import {
  REP_TARGET_BY_BLOCK_PHASE,
  DELOAD_REP_TARGET,
  PHASE_DURATION_WEEKS,
  DELOAD_WEIGHT_MULTIPLIER,
  DELOAD_SETS_PER_EXERCISE,
  SECONDS_PER_REP,
  SESSION_SECONDS,
  REST_SECONDS_BY_BLOCK,
  RPE_ADJUSTMENT_PERCENT_BY_EXPERIENCE,
  type Goal,
  type BlockType,
  type HomeKitType,
  type ExperienceLevel,
} from "@/lib/coach/types";
import { londonMidnight } from "@/lib/london-time";

const MIN_EXERCISE_COUNT = 4;
const SETS_PER_EXERCISE = 3;

// Structured JSON out of this function (brief §9), computed by plain code
// rather than an LLM call — see the confirmed decision this session:
// deterministic logic for the numbers, LLM only for narration
// (src/lib/coach-bot.ts).
const REP_TARGET_BY_GOAL: Record<Goal, number> = {
  weight_loss: 12,
  fitness: 12,
  muscle_gain: 10,
  strength: 5,
};

export interface GeneratedExercise {
  key: string;
  name: string;
  muscleGroup: string;
  sets: number;
  // Null only for a timed hold (plank, dead hang), which carries
  // durationSecondsTarget instead. Exactly one of the two is set.
  repsTarget: number | null;
  durationSecondsTarget: number | null;
  // null the very first time a member does this exercise — no default
  // is guessed at all (see computeWeightKg below); the member logs
  // their own real weight, and RPE-based progression takes over from
  // their second time on, same as it always has for every session
  // after the first.
  weightTargetKg: number | null;
  // Plain-English readout of the same deterministic rule that produced
  // weightTargetKg (see describeWeightChangeReason) — null exactly when
  // weightTargetKg is null (no prior history to explain against).
  weightChangeReason: string | null;
  // Prescribed rest after each of this exercise's sets, in seconds — see
  // computeRestSecondsForBlock. Always a real number (never null): every
  // exercise gets a rest value now, not just custom-built workouts.
  restSeconds: number;
  // Same "readout of the exact rule that ran" pattern as
  // weightChangeReason — see describeRestChangeReason. Null only when
  // there's no prior rest data to explain against (first time doing this
  // exercise, or its only prior instance never had a rest phase run).
  restChangeReason: string | null;
  // A harder (level-up) or easier (step-down) ladder rung the app suggests
  // switching to, with weightChangeReason explaining why. Bodyweight only;
  // null for almost every exercise. See bodyweight-progression.ts.
  suggestedExerciseKey: string | null;
}

export interface GenerateWorkoutInput {
  profile: CoachProfile;
  history: ExerciseHistoryEntry[];
  lastSession: RecentSessionSummary | null;
  // Optional (Stage 12) — absent means today's exact goal-based behavior,
  // byte-identical to before blocks existed. startedAt drives which
  // 4-week rep-range phase is active (see REP_TARGET_BY_BLOCK_PHASE);
  // required whenever activeBlock is given since every real caller
  // (resolveActiveBlock in workout-session.ts) always has it.
  activeBlock?: { blockType: BlockType; startedAt: string };
  // Optional, same "absent = today's exact behavior" idiom as
  // activeBlock — undefined or [] both mean unrestricted (the full
  // catalog, no equipment filtering), which is what every gym gets until
  // its pod_resources row is explicitly configured (see
  // getOrCreateWorkoutSession in workout-session.ts).
  availableEquipment?: HomeKitType[];
  // Member-chosen "never suggest this again" exclusions (2026-09-06,
  // member_avoided_exercises) — same hard-exclusion tier as injury/
  // equipment, unioned alongside them in every selection function below.
  // Undefined/[] both mean no member exclusions, same idiom as the two
  // exclusion sources above.
  avoidedKeys?: string[];
  // Self-reported "too long/too short/just right" from the member's most
  // recent completed session (2026-09-07) — see computeExerciseCount.
  // Undefined/null both mean "no signal yet," same idiom as every other
  // optional history-derived input here.
  lastDurationFeedback?: DurationFeedback | null;
  // Bodyweight reps/seconds history (2026-12-13) — see
  // bodyweight-progression.ts. Undefined/[] means no bodyweight history.
  bodyweightHistory?: BodyweightHistoryEntry[];
  // True for a session away from the pod (home kit): an empty equipment
  // list then means bodyweight only, not the full catalogue.
  strictEquipment?: boolean;
  // "Include harder exercises" (2026-12-13): swap some picks for harder
  // moves in the same muscle group — see preferHarderMoves.
  preferHarder?: boolean;
  // Injectable for deterministic phase-boundary testing; defaults to the
  // real current time in production.
  now?: Date;
}

// Which of the 3 rep-range phases (0-indexed) startedAt falls into,
// relative to now — same londonMidnight-based day-bucketing convention
// as training-block-state.ts's own week-boundary math, for the same
// reason (a naive UTC/local diff can land a phase change on the wrong
// day around the BST transition). Clamped to the last phase past week
// 12 rather than extrapolating a 4th phase — a block that's run past its
// nominal length (transition not yet confirmed) just holds at its
// hardest/lightest rep target, not something undefined.
export function blockPhaseIndex(startedAt: string, now: Date): 0 | 1 | 2 {
  const startMidnight = londonMidnight(new Date(startedAt)).getTime();
  const nowMidnight = londonMidnight(now).getTime();
  const weeksElapsed = Math.floor((nowMidnight - startMidnight) / (7 * 24 * 60 * 60 * 1000));
  if (weeksElapsed < PHASE_DURATION_WEEKS) return 0;
  if (weeksElapsed < PHASE_DURATION_WEEKS * 2) return 1;
  return 2;
}

// Exported for instantiateTemplate below — a template's weight/reps must
// be recomputed live every time it's used (RPE history and the active
// phase both change week to week), never baked in once at template
// creation, so this needs to be callable from outside this file too.
export function repsTargetForBlock(activeBlock: { blockType: BlockType; startedAt: string } | undefined, goal: Goal, now: Date): number {
  if (!activeBlock) return REP_TARGET_BY_GOAL[goal];
  if (activeBlock.blockType === "deload") return DELOAD_REP_TARGET;
  const phase = blockPhaseIndex(activeBlock.startedAt, now);
  return REP_TARGET_BY_BLOCK_PHASE[activeBlock.blockType][phase];
}

// How many exercises fit in a 50-minute session for this block/phase's
// rep target (2026-08-29, Carl's call — see types.ts's SECONDS_PER_REP/
// SESSION_SECONDS/REST_SECONDS_BY_BLOCK for the full reasoning). Blended
// 50/50 compound:isolation estimate rather than a real bin-packing
// algorithm — the actual exercise pool (selectExercises/
// generateWorkoutTemplateSet) already naturally mixes compound and
// isolation exercises across its muscle-group rotation, so this only
// needs to answer "how many slots", not "which type goes where". Floored
// at MIN_EXERCISE_COUNT (4) — the original fixed count — so this can only
// ever add exercises, never regress a session below what already shipped
// and was safety-reviewed.
export function computeExerciseCount(activeBlock: { blockType: BlockType; startedAt: string } | undefined, goal: Goal, now: Date): number {
  const blockType = activeBlock?.blockType ?? "hypertrophy";
  const sets = blockType === "deload" ? DELOAD_SETS_PER_EXERCISE : SETS_PER_EXERCISE;
  const reps = repsTargetForBlock(activeBlock, goal, now);
  const setSeconds = reps * SECONDS_PER_REP;
  const rest = REST_SECONDS_BY_BLOCK[blockType];
  const compoundSeconds = sets * (setSeconds + rest.compound);
  const isolationSeconds = sets * (setSeconds + rest.isolation);
  const blendedSeconds = (compoundSeconds + isolationSeconds) / 2;
  return Math.max(MIN_EXERCISE_COUNT, Math.floor(SESSION_SECONDS / blendedSeconds));
}

// Duration-feedback loop (2026-09-07, Carl: "too long, too short, just
// right — then it auto adjusts"). The exercise COUNT above never changes
// for this — Carl's explicit requirement is that core compound lifts
// (bench press, bent-over row, squat — whatever the block's own
// muscle-group rotation picked) always stay and always keep progressing,
// so exercise count is off-limits as a lever here. The real lever is
// accessory (isCompound: false) volume: same exercises, fewer or more
// sets. Never touches deload weeks (already its own separate, orthogonal
// reduced-volume mechanism) or compound exercises (protects progression).
const ACCESSORY_SETS_REDUCED = 2;
const ACCESSORY_SETS_INCREASED = 4;

function setsForExercise(exercise: CatalogExercise, blockType: BlockType, lastDurationFeedback: DurationFeedback | null | undefined): number {
  if (blockType === "deload") return DELOAD_SETS_PER_EXERCISE;
  if (exercise.isCompound) return SETS_PER_EXERCISE;
  if (lastDurationFeedback === "too_long") return ACCESSORY_SETS_REDUCED;
  if (lastDurationFeedback === "too_short") return ACCESSORY_SETS_INCREASED;
  return SETS_PER_EXERCISE;
}

export function generateWorkout(input: GenerateWorkoutInput): GeneratedExercise[] {
  const { profile, history, lastSession, activeBlock, availableEquipment, avoidedKeys, lastDurationFeedback, bodyweightHistory, strictEquipment, preferHarder, now = new Date() } = input;
  const exerciseCount = computeExerciseCount(activeBlock, profile.goal, now);
  const eligible = selectExercises(profile, lastSession, activeBlock ?? null, availableEquipment, avoidedKeys, exerciseCount, strictEquipment, preferHarder);
  const ctx: PlanContext = {
    profile,
    historyByKey: new Map(history.map((h) => [h.exerciseKey, h])),
    bodyweightByKey: new Map((bodyweightHistory ?? []).map((h) => [h.exerciseKey, h])),
    activeBlock,
    repsTarget: repsTargetForBlock(activeBlock, profile.goal, now),
    lastDurationFeedback,
    excludedKeys: new Set([
      ...getInjuryExcludedKeys(profile.injuries),
      ...getLevelExcludedKeys(profile.experience_level, unlockedCategoriesFor(profile)),
      ...getEquipmentExcludedKeys(availableEquipment, strictEquipment),
      ...(avoidedKeys ?? []),
    ]),
  };

  const generated = eligible.map((exercise) => planExercise(exercise, ctx));

  // Core moves to the end of the session (Carl's call, 2026-09-06) — real
  // programming convention (spinal/ab work last, once the big compound
  // lifts are done), not just a display preference. A stable partition,
  // not a full sort — every other muscle group keeps its existing
  // relative order from selectExercises' own rotation, core exercises
  // keep theirs too, just moved after everything else.
  const nonCore = generated.filter((e) => e.muscleGroup !== "core");
  const core = generated.filter((e) => e.muscleGroup === "core");
  return [...nonCore, ...core];
}

// Extracted from selectExercises's own filter so the exercise-swap flow
// (workout-session.ts) can validate a member-chosen replacement against
// the exact same injury exclusion generation itself uses, rather than a
// second copy of this logic that could drift.
//
// Singular/plural fix (2026-08-30) — every avoidIfInjury keyword except
// "shoulders" is stored in a form a natural plural still contains as a
// substring ("knee" ⊂ "knees"), so the raw substring check worked for
// them by accident. "shoulders" is the one keyword stored plural, so a
// member typing the far more natural singular ("shoulder injury", "bad
// shoulder") matched nothing and got zero exclusions — a real member
// reporting a real injury, silently ignored. Stripping a trailing "s"
// before matching makes the check singular/plural-insensitive for every
// regularly-pluralised keyword, not just a special case for this one.
function singularize(keyword: string): string {
  return keyword.endsWith("s") ? keyword.slice(0, -1) : keyword;
}

// Irregular plurals (2026-08-30, caught while expanding the keyword list to
// full body parts) — "calf" pluralises to "calves", not "calfs", so the
// same substring bug "shoulders" had would silently recur for the far more
// natural "my calves hurt" phrasing: singularize() only strips a trailing
// "s", which doesn't touch this case at all. Rather than special-case the
// match function again, list each keyword's irregular plural (if it has
// one) here — every other current/future keyword stays covered by
// singularize() alone.
const IRREGULAR_INJURY_PLURALS: Record<string, string> = {
  calf: "calves",
};

function injuryKeywordVariants(keyword: string): string[] {
  const variants = [singularize(keyword)];
  const irregular = IRREGULAR_INJURY_PLURALS[keyword];
  if (irregular) variants.push(irregular);
  return variants;
}

const LEVEL_RANK: Record<ExperienceLevel, number> = { beginner: 0, intermediate: 1, advanced: 2 };

// Exercises above the member's experience level — see MIN_LEVEL_BY_KEY.
// A category the member unlocked (on their profile, or "Include harder
// exercises" for one workout) lets its intermediate moves through;
// advanced moves still need an advanced level.
export function getLevelExcludedKeys(level: ExperienceLevel, unlocked: readonly string[] = []): string[] {
  const unlockedSet = new Set(unlocked);
  return Object.entries(MIN_LEVEL_BY_KEY)
    .filter(([key, minLevel]) => {
      if (LEVEL_RANK[minLevel] <= LEVEL_RANK[level]) return false;
      return !(minLevel === "intermediate" && unlockedSet.has(HARDER_CATEGORY_BY_KEY[key]));
    })
    .map(([key]) => key);
}

// Whether to offer "Include harder exercises": only a beginner has
// anything to gain, and not once they've ticked every category.
export function canChooseHarder(profile: Pick<CoachProfile, "experience_level" | "unlocked_exercise_categories">): boolean {
  return profile.experience_level === "beginner" && HARDER_CATEGORIES.some((c) => !(profile.unlocked_exercise_categories ?? []).includes(c));
}

// The categories in force for a profile: the ones it ticked, or all of
// them for a one-off harder workout.
export function unlockedCategoriesFor(profile: Pick<CoachProfile, "unlocked_exercise_categories">, harder = false): readonly string[] {
  return harder ? HARDER_CATEGORIES : (profile.unlocked_exercise_categories ?? []);
}

export function getInjuryExcludedKeys(injuries: string | null): string[] {
  const lower = (injuries ?? "").toLowerCase();
  return EXERCISE_CATALOG.filter((exercise) =>
    exercise.avoidIfInjury.some((keyword) => injuryKeywordVariants(keyword).some((variant) => lower.includes(variant)))
  ).map((exercise) => exercise.key);
}

// Mirrors getInjuryExcludedKeys above — extracted the same way so the
// exercise-swap flow (workout-session.ts's swapExercise) can validate a
// member-chosen replacement against the exact same equipment gate
// generation itself uses. Undefined/empty availableEquipment means
// unrestricted (an unconfigured pod_resources row) — nothing excluded.
//
// strict (2026-12-13): a session away from the pod, where the member told
// us exactly what kit they have. There an empty list means bodyweight only,
// and anything needing equipment they didn't tick is excluded.
export function getEquipmentExcludedKeys(availableEquipment: readonly HomeKitType[] | undefined, strict = false): string[] {
  if (!strict && (!availableEquipment || availableEquipment.length === 0)) return [];
  const available = new Set<HomeKitType>(availableEquipment ?? []);
  // Benches only count in strict (home) mode — every pod has one.
  const noBench = strict && !available.has("bench");
  return EXERCISE_CATALOG.filter(
    (exercise) =>
      (exercise.requiredEquipment !== null && !available.has(exercise.requiredEquipment)) ||
      (noBench && NEEDS_BENCH_KEYS.has(exercise.key))
  ).map((exercise) => exercise.key);
}

function selectExercises(
  profile: CoachProfile,
  lastSession: RecentSessionSummary | null,
  activeBlock: { blockType: BlockType } | null,
  availableEquipment: HomeKitType[] | undefined,
  avoidedKeys: string[] | undefined,
  exerciseCount: number,
  strictEquipment?: boolean,
  preferHarder?: boolean
): CatalogExercise[] {
  const excludedKeys = new Set([
    ...getInjuryExcludedKeys(profile.injuries),
    ...getLevelExcludedKeys(profile.experience_level, unlockedCategoriesFor(profile)),
    ...getEquipmentExcludedKeys(availableEquipment, strictEquipment),
    ...(avoidedKeys ?? []),
  ]);
  const safe = restrictLaddersToEntryRung(
    EXERCISE_CATALOG.filter((exercise) => !excludedKeys.has(exercise.key)),
    profile.experience_level
  );

  // A Strength block softly prefers compound lifts (heavier loads at
  // lower reps are a real place a poorly-chosen isolation exercise would
  // be a program-quality issue) — but only ever narrows *within* the
  // already injury-safe set, and falls back to the full safe set exactly
  // the way the muscle-group rotation below already does, rather than
  // ever re-including something injury-excluded or compounding two
  // narrowing filters into an over-constrained pool.
  const blockPreferred = activeBlock?.blockType === "strength" ? safe.filter((exercise) => exercise.isCompound) : safe;
  const blockPool = blockPreferred.length >= exerciseCount ? blockPreferred : safe;

  // Rotate away from muscle groups trained last session where possible —
  // only apply the rotation if it still leaves enough exercises to fill a
  // session; a small catalog or heavy injury filtering can otherwise
  // starve the list to nothing.
  const rotated = lastSession
    ? blockPool.filter((exercise) => !lastSession.muscleGroups.includes(exercise.muscleGroup))
    : blockPool;

  const pool = rotated.length >= exerciseCount ? rotated : blockPool;
  const picked = pool.slice(0, exerciseCount);
  return preferHarder ? preferHarderMoves(picked, pool) : picked;
}

// A member who asked for a harder workout should get one, not just be
// allowed one: the picks follow catalogue order, which lists the easier
// moves first. Swaps up to half the session for levelled moves
// (MIN_LEVEL_BY_KEY) in the same muscle group, from the already-filtered
// pool, so the session keeps its balance and every exclusion still holds.
export function preferHarderMoves(picked: CatalogExercise[], pool: CatalogExercise[]): CatalogExercise[] {
  const maxSwaps = Math.ceil(picked.length / 2);
  const used = new Set(picked.map((e) => e.key));
  let swaps = picked.filter((e) => MIN_LEVEL_BY_KEY[e.key]).length;
  return picked.map((exercise) => {
    if (swaps >= maxSwaps || MIN_LEVEL_BY_KEY[exercise.key]) return exercise;
    const harder = pool.find((c) => MIN_LEVEL_BY_KEY[c.key] && c.muscleGroup === exercise.muscleGroup && !used.has(c.key));
    if (!harder) return exercise;
    used.add(harder.key);
    swaps++;
    return harder;
  });
}

// null the very first time (see GeneratedExercise's own comment) — no
// per-experience-level *starting* weight is guessed at all, deliberately,
// since even a "conservative" guess is still the app guessing on a
// beginner's behalf rather than the beginner logging what they actually
// used. experience_level only affects the RATE of change from the second
// time on (adjustForRpe below), never the first-time blank.
function computeWeightKg(exercise: CatalogExercise, profile: CoachProfile, prior: ExerciseHistoryEntry | undefined): number | null {
  if (!prior) {
    return null;
  }
  return roundToNearestPlate(adjustForRpe(prior.lastWeightKg, prior.lastRpe, profile.experience_level));
}

// Blocks only ever change which repsTarget/exercise pool feed into the
// existing RPE-driven logic above, plus (deload only) a fixed post-hoc
// discount — computeWeightKg/adjustForRpe/roundToNearestPlate themselves
// stay byte-identical, the actual weight-picking mechanism this app's
// safety review has already covered is untouched by which block is active.
// Exported for reuse by the exercise-swap flow (workout-session.ts),
// which needs to pick a starting weight for a newly-swapped-in exercise
// via the exact same RPE-history/deload-discount logic as generation.
// A still-null raw weight (no history for this exercise yet) stays null
// — there's nothing for a deload discount to apply to.
export function computeWeightKgForBlock(
  exercise: CatalogExercise,
  profile: CoachProfile,
  prior: ExerciseHistoryEntry | undefined,
  activeBlock: { blockType: BlockType } | undefined
): number | null {
  const raw = computeWeightKg(exercise, profile, prior);
  if (raw === null) return null;
  if (activeBlock?.blockType === "deload") {
    return roundToNearestPlate(raw * DELOAD_WEIGHT_MULTIPLIER);
  }
  return raw;
}

// "Why did this change?" (Carl, 2026-09-06, from competitor research — the
// single most-repeated complaint across Fitbod/Future/Zing/JSA was weight
// targets that felt random with no visible reasoning). Deliberately just a
// plain-English readout of the exact rule adjustForRpe/computeWeightKgForBlock
// already ran — never a separately-invented explanation, so it can never
// drift out of sync with the real number shown. Null exactly when
// computeWeightKgForBlock also returns null (no prior history to explain
// against — the "first time doing this" copy already in workout-view.tsx
// covers that case on its own).
export function describeWeightChangeReason(
  prior: ExerciseHistoryEntry | undefined,
  activeBlock: { blockType: BlockType } | undefined
): string | null {
  if (!prior) return null;
  if (activeBlock?.blockType === "deload") {
    return "Deload week — weight reduced on purpose so you can recover.";
  }
  const lastWeight = `${prior.lastWeightKg}kg last time`;
  if (prior.lastRpe === null) {
    return `Held the same as ${lastWeight} — no difficulty rating was logged.`;
  }
  if (prior.lastRpe <= 2) {
    return `Increased from ${lastWeight} — that felt easy (RPE ${prior.lastRpe}).`;
  }
  if (prior.lastRpe === 3) {
    return `Held the same as ${lastWeight} — that felt just right (RPE 3).`;
  }
  return `Reduced slightly from ${lastWeight} — that felt hard (RPE ${prior.lastRpe}).`;
}

// RPE 1-2 (Effortless/Easy) trends the weight up, 3 (Just Right) holds it,
// 4-5 (Hard/Killer) holds or trends it down — the rule added to
// MyFitPod-App-Brief.docx §9 this session. No RPE logged for the prior
// set (member skipped it) holds the weight rather than guessing. The
// magnitude of that up/down move is scaled by experience_level
// (2026-08-30, see RPE_ADJUSTMENT_PERCENT_BY_EXPERIENCE's own comment in
// types.ts for why beginners move faster, not slower) — intermediate's
// 5% is unchanged from this rule's original single flat value.
function adjustForRpe(lastWeightKg: number, lastRpe: number | null, experienceLevel: ExperienceLevel): number {
  if (lastRpe === null) return lastWeightKg;
  const delta = RPE_ADJUSTMENT_PERCENT_BY_EXPERIENCE[experienceLevel];
  if (lastRpe <= 2) return lastWeightKg * (1 + delta);
  if (lastRpe === 3) return lastWeightKg;
  return lastWeightKg * (1 - delta);
}

// Rest-timer intelligence loop (2026-09-07, Carl: "full!" — capture actual
// rest taken and use it to adjust future prescriptions, not just display a
// countdown). REST_SECONDS_BY_BLOCK already existed but was only ever used
// to estimate session length (computeExerciseCount above), never actually
// applied as a real per-set value — this is that same baseline, now
// surfaced and made adaptive per member, same spirit as adjustForRpe.
const REST_ADJUSTMENT_SECONDS = 15;
const REST_MIN_SECONDS = 45;
const REST_MAX_SECONDS = 240;

function baseRestSeconds(exercise: CatalogExercise, blockType: BlockType): number {
  const rest = REST_SECONDS_BY_BLOCK[blockType];
  return exercise.isCompound ? rest.compound : rest.isolation;
}

// Cutting the prescribed rest short (<=80% of it) with an easy-to-moderate
// RPE afterward (<=3, or no RPE logged) means the member recovered fine on
// less than the flat default assumes — trim it. Cutting it short AND
// still rating it hard (RPE 4-5), or consistently going well over the
// prescribed time (>=115%), means they needed more than prescribed either
// way — extend it. Anything else (roughly on-target) holds. A single-step
// adjustment from last time only, same "no cumulative memory, just react
// to the most recent real signal" design as adjustForRpe — bounded by
// REST_MIN/MAX so repeated adjustments can't drift to an unreasonable
// extreme over many sessions.
function adjustRestSeconds(baseSeconds: number, prior: ExerciseHistoryEntry | undefined): number {
  if (!prior || prior.lastRestActualSeconds === null || prior.lastRestPrescribedSeconds === null) {
    return baseSeconds;
  }
  const ratio = prior.lastRestActualSeconds / prior.lastRestPrescribedSeconds;
  const cutShort = ratio <= 0.8;
  const wentOver = ratio >= 1.15;
  const rpe = prior.lastRpe;

  if (cutShort && (rpe === null || rpe <= 3)) {
    return Math.max(REST_MIN_SECONDS, baseSeconds - REST_ADJUSTMENT_SECONDS);
  }
  if ((cutShort || wentOver) && rpe !== null && rpe >= 4) {
    return Math.min(REST_MAX_SECONDS, baseSeconds + REST_ADJUSTMENT_SECONDS);
  }
  return baseSeconds;
}

export function computeRestSecondsForBlock(
  exercise: CatalogExercise,
  prior: ExerciseHistoryEntry | undefined,
  activeBlock: { blockType: BlockType } | undefined
): number {
  const base = baseRestSeconds(exercise, activeBlock?.blockType ?? "hypertrophy");
  return adjustRestSeconds(base, prior);
}

// Same "never a separately-invented explanation" rule as
// describeWeightChangeReason — a plain readout of what adjustRestSeconds
// above actually did, so it can never drift out of sync with the real
// number shown. Null exactly when there's no real prior rest data to
// explain against (first time doing this exercise, or its last instance
// never had a rest phase run) — the "first time doing this" copy already
// in workout-view.tsx covers that case on its own, same as weight.
export function describeRestChangeReason(
  exercise: CatalogExercise,
  prior: ExerciseHistoryEntry | undefined,
  activeBlock: { blockType: BlockType } | undefined
): string | null {
  if (!prior || prior.lastRestActualSeconds === null || prior.lastRestPrescribedSeconds === null) return null;
  const base = baseRestSeconds(exercise, activeBlock?.blockType ?? "hypertrophy");
  const adjusted = adjustRestSeconds(base, prior);
  if (adjusted < base) return "Shortened slightly — you rested less than this last time and it still felt fine.";
  if (adjusted > base) return "Extended slightly — last time either you needed more than this, or cutting it short felt hard.";
  return "Same as usual for this kind of exercise.";
}

function roundToNearestPlate(kg: number, increment = 1.25): number {
  if (kg === 0) return 0;
  return Math.round(kg / increment) * increment;
}

// Persistent Hypertrophy A/B/C rotation (2026-08-27) — Carl: pod members
// realistically train up to ~3x/week, so the default should stay
// full-body per session, but the exercise *selection* should repeat as
// a consistent "Workout A/B/C" for the length of a training-block phase
// instead of being picked fresh every session the way generateWorkout()
// above always has. See workout-templates.ts for where these get
// persisted/rotated; this file only ever picks *which* exercises go in
// each template — weight/reps are deliberately never computed here (see
// instantiateTemplate below), since RPE history and the active phase
// both keep changing for as long as a template stays in rotation.
//
// Each template covers however many exercises computeExerciseCount says
// fit in 50 minutes for the active phase (2026-08-29 — previously a flat
// 4, matching EXERCISE_COUNT). Legs leads every letter (the largest
// muscle group, and every full-body program trains it every session,
// 2026-08-27's original reasoning) and reappears once more near the end
// of a longer session rather than a fixed slot count; the middle slots
// are the original 3-group picks per letter so the *set* of three
// templates still collectively balances the week the same way it always
// has, just with more depth per letter when the time budget allows it.
// 8 entries covers computeExerciseCount's realistic range (4-9); a count
// past that just gets what the list has (see the .slice below). Same
// "invented but defensible, not literature-perfect" category as this
// file's other program-design constants — order is Carl's to refine.
const TEMPLATE_LETTERS = ["A", "B", "C"] as const;
export type TemplateLetter = (typeof TEMPLATE_LETTERS)[number];

const TEMPLATE_MUSCLE_GROUP_PRIORITY: Record<TemplateLetter, MuscleGroup[]> = {
  A: ["legs", "chest", "back", "core", "shoulders", "arms", "legs", "core"],
  B: ["legs", "shoulders", "back", "arms", "chest", "core", "legs", "shoulders"],
  C: ["legs", "chest", "shoulders", "core", "back", "arms", "legs", "chest"],
};

// Squat/bench/deadlift split for Strength blocks specifically (2026-08-29,
// Carl's call) — replaces the muscle-group rotation above for Strength
// only; Hypertrophy/Deload are untouched. Adapted from Sebastian Oreb's
// real, published coaching approach (strengthsystem.com, Melbourne
// Personal Trainers' Wolf's Den interview, Men's Health AU — researched
// 2026-08-29, not invented): one main compound lift per session,
// accessories chosen for *structural balance* around that lift's actual
// weak points (posterior chain / unilateral stability for squat; upper
// back / external rotators / triceps for bench; posterior chain / lats /
// bracing for deadlift) rather than generic per-muscle-group volume.
// Deliberately does NOT follow his real competition-phase intensity
// (near-max unsupervised singles/doubles) — this app's existing 3-rep
// floor (REP_TARGET_BY_BLOCK_PHASE.strength, computeWeightKgForBlock)
// stays exactly as it was; these are unstaffed pods with no spotter (see
// generateWorkout's own comment on why strength never goes below 3 reps).
// Fixed key lists, not muscle-group filters — this is deliberate exercise
// curation, so an excluded pick is skipped (see selectStrengthFocusPlan
// below), never swapped for an unrelated same-muscle-group substitute.
const STRENGTH_FOCUS_PLAN: Record<TemplateLetter, { label: string; keys: string[] }> = {
  A: {
    label: "Squat Day",
    // leg_extension/lying_leg_curl — the gym's 2-in-1 leg extension/curl
    // machine (Carl, 2026-08-29): direct quad + hamstring isolation,
    // exactly the "weak point" accessory pairing Oreb's structural-balance
    // approach calls for around a squat.
    keys: [
      "barbell_squat",
      "leg_extension",
      "lying_leg_curl",
      "barbell_hip_thrust",
      "plank",
      "barbell_front_squat",
      "dumbbell_bulgarian_split_squat",
      "romanian_deadlift",
    ],
  },
  B: {
    label: "Bench Day",
    keys: ["barbell_bench_press", "barbell_overhead_press", "barbell_bent_over_row", "cable_face_pull", "tricep_pushdown", "lat_pulldown", "seated_row"],
  },
  C: {
    label: "Deadlift Day",
    // lying_leg_curl here too — hamstrings are one of the biggest direct
    // contributors to the deadlift, same 2-in-1 machine.
    keys: ["barbell_deadlift", "lying_leg_curl", "barbell_bent_over_row", "barbell_hip_thrust", "plank", "lat_pulldown", "romanian_deadlift", "dumbbell_russian_twist"],
  },
};

// "Squat Day"/"Bench Day"/"Deadlift Day" for a Strength-block template's
// letter, null for any other block type — pure lookup, safe to call from
// client components (no server-only import) so /training's preview and
// any future workout-screen label can both use it without threading the
// full plan through props.
export function getStrengthFocusLabel(letter: TemplateLetter, blockType: BlockType | undefined): string | null {
  return blockType === "strength" ? STRENGTH_FOCUS_PLAN[letter].label : null;
}

// Injury/equipment-filtered candidates only (safe) — an excluded key
// (main lift or accessory) is skipped outright rather than backfilled
// with something else, same "never guess, degrade honestly" posture as
// the muscle-group path's own zero-candidates case. Capped at
// exerciseCount same as every other selection path.
function selectStrengthFocusExercises(letter: TemplateLetter, safe: CatalogExercise[], exerciseCount: number): CatalogExercise[] {
  const bySafeKey = new Map(safe.map((e) => [e.key, e]));
  const picked: CatalogExercise[] = [];
  for (const key of STRENGTH_FOCUS_PLAN[letter].keys) {
    if (picked.length >= exerciseCount) break;
    const exercise = bySafeKey.get(key);
    if (exercise) picked.push(exercise);
  }
  return picked;
}

export interface TemplateExercisePick {
  key: string;
  name: string;
  muscleGroup: string;
}

export interface GeneratedTemplate {
  letter: TemplateLetter;
  exercises: TemplateExercisePick[];
}

// Only the injury/equipment exclusions apply here — no lastSession
// rotation (there's no single "last session" once exercises repeat across
// weeks) and no Strength-block compound preference (that's selectExercises'
// per-session bias for the goal-based fallback path; a template's own
// muscle-group priority list already leads with legs/compounds). Exercise
// count IS phase-specific (2026-08-29) — templates are already generated
// fresh per phase (see getTemplateSet's phase_index key), so there's no
// staleness risk in sizing a template to the phase active when it's built.
//
// track "home" (2026-12-13): the A/B/C set for sessions away from the pod.
// Strict equipment (only the kit the member ticked), no barbell-based
// Strength focus days (a home Strength block uses the muscle-group rotation
// with harder ladder rungs instead), and no conditioning moves as straight
// sets (a burpee isn't a "3 x 12" exercise).
export function generateWorkoutTemplateSet(input: {
  profile: CoachProfile;
  availableEquipment?: HomeKitType[];
  avoidedKeys?: string[];
  activeBlock?: { blockType: BlockType; startedAt: string };
  track?: "pod" | "home";
  now?: Date;
}): GeneratedTemplate[] {
  const { profile, availableEquipment, avoidedKeys, activeBlock, track = "pod", now = new Date() } = input;
  const isHome = track === "home";
  const excludedKeys = new Set([
    ...getInjuryExcludedKeys(profile.injuries),
    ...getLevelExcludedKeys(profile.experience_level, unlockedCategoriesFor(profile)),
    ...getEquipmentExcludedKeys(availableEquipment, isHome),
    ...(avoidedKeys ?? []),
  ]);
  const safe = restrictLaddersToEntryRung(
    EXERCISE_CATALOG.filter((exercise) => !excludedKeys.has(exercise.key) && !(isHome && exercise.isConditioning)),
    profile.experience_level
  );
  const exerciseCount = computeExerciseCount(activeBlock, profile.goal, now);

  if (activeBlock?.blockType === "strength" && !isHome) {
    return TEMPLATE_LETTERS.map((letter) => {
      const exercises = selectStrengthFocusExercises(letter, safe, exerciseCount);
      return { letter, exercises: exercises.map((e) => ({ key: e.key, name: e.name, muscleGroup: e.muscleGroup })) };
    });
  }

  const usedKeys = new Set<string>();

  return TEMPLATE_LETTERS.map((letter) => {
    const groups = TEMPLATE_MUSCLE_GROUP_PRIORITY[letter].slice(0, Math.min(exerciseCount, TEMPLATE_MUSCLE_GROUP_PRIORITY[letter].length));
    // Plain loop rather than .map(), unlike before — usedInLetter has to
    // update mid-loop now that a muscle group (e.g. legs) can appear twice
    // in the same letter's groups list; a .map() only reading usedKeys
    // (updated once, after the whole letter finishes) would pick the exact
    // same exercise for both occurrences instead of two different ones.
    const usedInLetter = new Set<string>();
    const exercises: CatalogExercise[] = [];
    for (const muscleGroup of groups) {
      const candidates = safe.filter((e) => e.muscleGroup === muscleGroup && !usedInLetter.has(e.key));
      if (candidates.length === 0) continue;
      // Prefer an option no earlier template in this set has used yet, so
      // A/B/C differ as much as the catalog allows — falls back to reuse
      // only when a muscle group has no fresh candidate left (e.g.
      // shoulders/core before the 2026-08-27 catalog expansion, which had
      // exactly one option each).
      const fresh = candidates.filter((e) => !usedKeys.has(e.key));
      const chosen = (fresh.length > 0 ? fresh : candidates)[0];
      exercises.push(chosen);
      usedInLetter.add(chosen.key);
    }
    // A muscle group with zero eligible exercises left (heavy injury/
    // equipment exclusion, or the catalog exhausted for it) just means
    // fewer exercises than exerciseCount for this letter — same "never
    // guess, degrade honestly" posture as generateWorkout's own fallback
    // chain.

    for (const e of exercises) usedKeys.add(e.key);
    return { letter, exercises: exercises.map((e) => ({ key: e.key, name: e.name, muscleGroup: e.muscleGroup })) };
  });
}

// Stage 3 (2026-08-29) — "focus day" selection, one of two member-chosen
// alternatives to the default A/B/C rotation above (the other,
// build-your-own, needs no selection function at all: workout-session.ts
// builds its TemplateExercisePick[] straight from the member's own picks).
// Only injury/equipment exclusions apply, same as generateWorkoutTemplateSet
// — no lastSession rotation (this is a one-off choice, not a repeating
// template) and no Strength-block compound preference (same reasoning as
// that function's own comment).
const FOCUS_EXERCISE_MAX = 6;

// Picks up to FOCUS_EXERCISE_MAX exercises from the member's chosen
// muscle group(s), round-robining across groups (rather than exhausting
// the first group before touching the second) so a 2-group focus day
// balances between them. Selection only — instantiateTemplate below turns
// the result into a live weight/reps plan, same as every other selection
// function in this file.
export function pickFocusExercises(
  profile: CoachProfile,
  availableEquipment: HomeKitType[] | undefined,
  muscleGroups: MuscleGroup[],
  avoidedKeys?: string[],
  strictEquipment?: boolean,
  preferHarder?: boolean
): TemplateExercisePick[] {
  const excludedKeys = new Set([
    ...getInjuryExcludedKeys(profile.injuries),
    ...getLevelExcludedKeys(profile.experience_level, unlockedCategoriesFor(profile)),
    ...getEquipmentExcludedKeys(availableEquipment, strictEquipment),
    ...(avoidedKeys ?? []),
  ]);
  const pool = restrictLaddersToEntryRung(
    EXERCISE_CATALOG.filter((e) => !excludedKeys.has(e.key)),
    profile.experience_level
  );
  const byGroup = muscleGroups.map((group) => pool.filter((e) => e.muscleGroup === group));

  const picked: CatalogExercise[] = [];
  for (let round = 0; picked.length < FOCUS_EXERCISE_MAX; round++) {
    const before = picked.length;
    for (const group of byGroup) {
      if (picked.length >= FOCUS_EXERCISE_MAX) break;
      const candidate = group[round];
      if (candidate) picked.push(candidate);
    }
    if (picked.length === before) break; // every chosen group's candidates exhausted
  }

  return (preferHarder ? preferHarderMoves(picked, pool) : picked).map((e) => ({ key: e.key, name: e.name, muscleGroup: e.muscleGroup }));
}

// Turns a chosen template's fixed exercise list into a live plan —
// weight and reps are computed fresh every time a template is used,
// exactly the way generateWorkout() always has, so RPE-driven
// progression keeps working across every repeat of the same template
// within its phase. A template exercise key that's somehow no longer in
// the catalog (shouldn't happen — nothing removes catalog entries) is
// skipped rather than crashing.
export function instantiateTemplate(
  templateExercises: TemplateExercisePick[],
  profile: CoachProfile,
  history: ExerciseHistoryEntry[],
  activeBlock: { blockType: BlockType; startedAt: string } | undefined,
  now: Date = new Date(),
  lastDurationFeedback?: DurationFeedback | null,
  options?: { bodyweightHistory?: BodyweightHistoryEntry[]; excludedKeys?: Set<string> }
): GeneratedExercise[] {
  const bodyweightHistory = options?.bodyweightHistory ?? [];
  const ctx: PlanContext = {
    profile,
    historyByKey: new Map(history.map((h) => [h.exerciseKey, h])),
    bodyweightByKey: new Map(bodyweightHistory.map((h) => [h.exerciseKey, h])),
    activeBlock,
    repsTarget: repsTargetForBlock(activeBlock, profile.goal, now),
    lastDurationFeedback,
    excludedKeys: options?.excludedKeys,
  };

  const usedKeys = new Set<string>();
  const instantiated: GeneratedExercise[] = [];
  for (const ex of templateExercises) {
    const templateEntry = EXERCISE_CATALOG.find((c) => c.key === ex.key);
    if (!templateEntry) continue;
    const catalogEntry = currentLadderRung(templateEntry, bodyweightHistory, options?.excludedKeys, usedKeys);
    if (usedKeys.has(catalogEntry.key)) continue;
    usedKeys.add(catalogEntry.key);
    instantiated.push(planExercise(catalogEntry, ctx));
  }

  // Core last (see generateWorkout's own identical comment) — applied
  // here too since a template's fixed exercise list is the path an
  // onboarded member with an active block actually takes every session,
  // not generateWorkout's own ordering, which only ever runs as its
  // fallback when resolveActiveBlock finds no block at all.
  const nonCore = instantiated.filter((e) => e.muscleGroup !== "core");
  const core = instantiated.filter((e) => e.muscleGroup === "core");
  return [...nonCore, ...core];
}

// Everything planExercise needs that doesn't change per exercise.
export interface PlanContext {
  profile: CoachProfile;
  historyByKey: Map<string, ExerciseHistoryEntry>;
  bodyweightByKey: Map<string, BodyweightHistoryEntry>;
  activeBlock: { blockType: BlockType; startedAt: string } | undefined;
  repsTarget: number;
  lastDurationFeedback?: DurationFeedback | null;
  // Needed to offer a ladder level-up/step-down: a suggestion is only ever
  // made for a rung that passes the same injury/equipment/avoided checks as
  // generation. Undefined means no suggestions at all.
  excludedKeys?: Set<string>;
}

// One catalogue exercise turned into today's prescription. Weighted moves
// keep the RPE weight rule exactly as before; bodyweight moves (2026-12-13)
// get reps/seconds progression instead, with no weight target at all.
export function planExercise(exercise: CatalogExercise, ctx: PlanContext): GeneratedExercise {
  const { profile, activeBlock, lastDurationFeedback } = ctx;
  const blockType = activeBlock?.blockType ?? "hypertrophy";
  const prior = ctx.historyByKey.get(exercise.key);
  const base = {
    key: exercise.key,
    name: exercise.name,
    muscleGroup: exercise.muscleGroup,
    sets: setsForExercise(exercise, blockType, lastDurationFeedback),
    restSeconds: computeRestSecondsForBlock(exercise, prior, activeBlock),
    restChangeReason: describeRestChangeReason(exercise, prior, activeBlock),
  };

  if (isBodyweightExercise(exercise)) {
    const { harder, easier } = ladderNeighbours(exercise, ctx.excludedKeys);
    const prescription = prescribeBodyweight({ exercise, prior: ctx.bodyweightByKey.get(exercise.key), blockType, harder, easier });
    return {
      ...base,
      repsTarget: prescription.repsTarget,
      durationSecondsTarget: prescription.durationSecondsTarget,
      weightTargetKg: null,
      weightChangeReason: prescription.reason,
      suggestedExerciseKey: prescription.suggestion?.toKey ?? null,
    };
  }

  return {
    ...base,
    repsTarget: ctx.repsTarget,
    durationSecondsTarget: null,
    weightTargetKg: computeWeightKgForBlock(exercise, profile, prior, activeBlock),
    weightChangeReason: describeWeightChangeReason(prior, activeBlock),
    suggestedExerciseKey: null,
  };
}

// The adjacent rungs of an exercise's ladder that the member is allowed to
// do. Only the immediate neighbour: if the next rung is excluded (say it
// needs a pull-up bar they don't have) there's no suggestion, rather than
// skipping two rungs at once.
export function ladderNeighbours(
  exercise: CatalogExercise,
  excludedKeys: Set<string> | undefined
): { harder: CatalogExercise | null; easier: CatalogExercise | null } {
  if (!exercise.ladder || !excludedKeys) return { harder: null, easier: null };
  const { family, rung } = exercise.ladder;
  const find = (target: number) =>
    EXERCISE_CATALOG.find((e) => e.ladder?.family === family && e.ladder.rung === target && !excludedKeys.has(e.key)) ?? null;
  return { harder: find(rung + 1), easier: find(rung - 1) };
}

// Templates fix exercise *selection* for a phase, but a member who accepted
// a level-up should keep the harder version next time rather than drop
// back to the template's original rung. So a ladder exercise resolves to
// whichever rung of its family the member did most recently, provided
// that rung is still allowed and isn't already in today's plan.
export function currentLadderRung(
  templateEntry: CatalogExercise,
  bodyweightHistory: BodyweightHistoryEntry[],
  excludedKeys: Set<string> | undefined,
  usedKeys: Set<string>
): CatalogExercise {
  if (!templateEntry.ladder || !excludedKeys) return templateEntry;
  const family = templateEntry.ladder.family;
  let latest: { entry: CatalogExercise; rank: number } | null = null;
  for (const h of bodyweightHistory) {
    const entry = EXERCISE_CATALOG.find((e) => e.key === h.exerciseKey);
    if (!entry?.ladder || entry.ladder.family !== family) continue;
    if (!latest || h.sessionRank < latest.rank) latest = { entry, rank: h.sessionRank };
  }
  if (!latest || latest.entry.key === templateEntry.key) return templateEntry;
  if (excludedKeys.has(latest.entry.key) || usedKeys.has(latest.entry.key)) return templateEntry;
  return latest.entry;
}

// Ladder rungs above a member's entry point never appear in a generated
// plan cold: each family contributes exactly one rung, the highest allowed
// one at or below LADDER_ENTRY_RUNG for their experience level (falling
// back to a lower rung when injuries/equipment exclude it). Exercises that
// aren't in a ladder pass straight through.
export function restrictLaddersToEntryRung(pool: CatalogExercise[], experience: ExperienceLevel): CatalogExercise[] {
  const chosen = new Map<LadderFamily, CatalogExercise>();
  for (const exercise of pool) {
    if (!exercise.ladder) continue;
    const { family, rung } = exercise.ladder;
    if (rung > LADDER_ENTRY_RUNG[family][experience]) continue;
    const current = chosen.get(family);
    if (!current || rung > (current.ladder?.rung ?? 0)) chosen.set(family, exercise);
  }
  return pool.filter((exercise) => !exercise.ladder || chosen.get(exercise.ladder.family)?.key === exercise.key);
}
