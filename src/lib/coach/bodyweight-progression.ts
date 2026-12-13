import type { CatalogExercise } from "@/lib/coach/exercise-catalog";
import type { BlockType } from "@/lib/coach/types";

// Bodyweight progression (2026-12-13). Weighted exercises progress by
// changing the load (generate-workout.ts's adjustForRpe). A push-up has no
// load to change, so it progresses the way calisthenics coaching does:
//
// 1. Double progression: work within a rep range. Hit the target on every
//    set and it goes up next time (+1, or +2 if it felt easy). Miss it and
//    the target stays put until you hit it.
// 2. Holds (plank, dead hang, wall sit) work the same way in seconds.
// 3. Ladders: at the top of the range, the app suggests the next harder
//    version (a level-up). If the bottom of the range was a real struggle,
//    it suggests the easier version (a step-down). Always a suggestion the
//    member accepts or ignores, with the reason shown, never automatic.
//
// Same "plain readout of the rule that ran" principle as
// describeWeightChangeReason: the reason text is built from the same
// numbers that produced the target, so it can't drift from it.

export interface BodyweightHistoryEntry {
  exerciseKey: string;
  // 0 = the member's most recent session; lower is more recent.
  sessionRank: number;
  // One value per completed set of the most recent appearance.
  repsActual: number[];
  secondsActual: number[];
  repsTarget: number | null;
  secondsTarget: number | null;
  // RPE 1-5, recorded on the last set only (same as weighted exercises).
  lastRpe: number | null;
}

export interface BodyweightPrescription {
  repsTarget: number | null;
  durationSecondsTarget: number | null;
  reason: string | null;
  suggestion: { kind: "level_up" | "step_down"; toKey: string } | null;
}

interface Range {
  low: number;
  high: number;
  step: number;
}

// Rep ranges: hypertrophy 8-15 is the standard bodyweight hypertrophy
// window; strength 5-10 pushes members onto harder ladder rungs sooner
// rather than grinding out 20+ easy reps. Holds: 20-60s, 5s steps. Same
// "defensible, not literature-perfect" category as types.ts's constants;
// Carl's to refine.
const REP_RANGE_BY_BLOCK: Record<BlockType, Range> = {
  hypertrophy: { low: 8, high: 15, step: 1 },
  strength: { low: 5, high: 10, step: 1 },
  deload: { low: 8, high: 15, step: 1 },
};
const HOLD_RANGE: Range = { low: 20, high: 60, step: 5 };

const HARD_RPE = 4;
const EASY_RPE = 2;

function clamp(value: number, range: Range): number {
  return Math.min(range.high, Math.max(range.low, value));
}

function unitLabel(value: number, isHold: boolean): string {
  if (isHold) return `${value}s`;
  return value === 1 ? "1 rep" : `${value} reps`;
}

function feltLabel(rpe: number | null): string {
  if (rpe === null) return "no difficulty rating was logged";
  if (rpe <= EASY_RPE) return "it felt easy";
  return "it felt just right";
}

export function prescribeBodyweight(input: {
  exercise: CatalogExercise;
  prior: BodyweightHistoryEntry | undefined;
  blockType: BlockType;
  // The next harder / easier eligible rung in this exercise's ladder, if
  // any (already filtered for injuries, equipment and avoided exercises).
  harder?: Pick<CatalogExercise, "key" | "name"> | null;
  easier?: Pick<CatalogExercise, "key" | "name"> | null;
}): BodyweightPrescription {
  const { exercise, prior, blockType, harder, easier } = input;
  const isHold = exercise.measure === "hold";
  const range = isHold ? HOLD_RANGE : REP_RANGE_BY_BLOCK[blockType];
  const build = (target: number, reason: string | null, suggestion: BodyweightPrescription["suggestion"] = null): BodyweightPrescription => ({
    repsTarget: isHold ? null : target,
    durationSecondsTarget: isHold ? target : null,
    reason,
    suggestion,
  });

  const achieved = prior ? (isHold ? prior.secondsActual : prior.repsActual) : [];
  // First time, or the only history is in the other unit (e.g. a plank
  // logged as reps before holds existed): start at the bottom of the range.
  if (!prior || achieved.length === 0) {
    return build(range.low, null);
  }

  const lastTarget = clamp((isHold ? prior.secondsTarget : prior.repsTarget) ?? range.low, range);
  const worst = Math.min(...achieved);
  const best = Math.max(...achieved);
  const rpe = prior.lastRpe;

  if (blockType === "deload") {
    return build(lastTarget, `Deload week: same target as last time (${unitLabel(lastTarget, isHold)}), fewer sets, so you can recover.`);
  }

  const hitEverySet = worst >= lastTarget;

  if (hitEverySet) {
    if (rpe !== null && rpe >= HARD_RPE) {
      return build(lastTarget, `Same as last time: you hit ${unitLabel(lastTarget, isHold)} on every set, but it felt hard (RPE ${rpe}).`);
    }
    const increase = rpe !== null && rpe <= EASY_RPE ? range.step * 2 : range.step;
    const next = lastTarget + increase;
    if (next > range.high) {
      if (harder) {
        return build(
          range.high,
          `You hit ${unitLabel(lastTarget, isHold)} on every set, the top of the range. Ready for a harder version: ${harder.name}?`,
          { kind: "level_up", toKey: harder.key }
        );
      }
      return build(range.high, `You hit ${unitLabel(lastTarget, isHold)} on every set, the top of the range. Holding here: slow each rep down to keep it challenging.`);
    }
    return build(next, `Up to ${unitLabel(next, isHold)}: you hit ${unitLabel(lastTarget, isHold)} on every set and ${feltLabel(rpe)}.`);
  }

  if (best < range.low && rpe !== null && rpe >= HARD_RPE && easier) {
    return build(
      lastTarget,
      `Last time was a real struggle (best set: ${unitLabel(best, isHold)}). An easier version, ${easier.name}, will build you up faster.`,
      { kind: "step_down", toKey: easier.key }
    );
  }

  return build(lastTarget, `Same target as last time: keep working towards ${unitLabel(lastTarget, isHold)} on every set (your best set was ${unitLabel(best, isHold)}).`);
}
