import { describe, it, expect } from "vitest";
import { prescribeBodyweight, type BodyweightHistoryEntry } from "./bodyweight-progression";
import { CALISTHENICS_EXERCISES } from "./calisthenics-catalog";
import type { CatalogExercise } from "./exercise-catalog";

function exercise(key: string): CatalogExercise {
  const found = CALISTHENICS_EXERCISES.find((e) => e.key === key);
  if (!found) throw new Error(`no exercise ${key}`);
  return found;
}

function history(overrides: Partial<BodyweightHistoryEntry> = {}): BodyweightHistoryEntry {
  return {
    exerciseKey: "push_up",
    sessionRank: 0,
    repsActual: [10, 10, 10],
    secondsActual: [],
    repsTarget: 10,
    secondsTarget: null,
    lastRpe: 3,
    ...overrides,
  };
}

const pushUp = exercise("push_up");
const declinePushUp = exercise("decline_push_up");
const inclinePushUp = exercise("incline_push_up");

describe("prescribeBodyweight: reps", () => {
  it("starts at the bottom of the range with no history, and no reason", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: undefined, blockType: "hypertrophy" });
    expect(result).toEqual({ repsTarget: 8, durationSecondsTarget: null, reason: null, suggestion: null });
  });

  it("adds one rep after hitting the target on every set at RPE 3", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: history(), blockType: "hypertrophy" });
    expect(result.repsTarget).toBe(11);
    expect(result.reason).toContain("Up to 11 reps");
  });

  it("adds two reps when it felt easy", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: history({ lastRpe: 2 }), blockType: "hypertrophy" });
    expect(result.repsTarget).toBe(12);
  });

  it("holds the target when every set was hit but it felt hard", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: history({ lastRpe: 4 }), blockType: "hypertrophy" });
    expect(result.repsTarget).toBe(10);
    expect(result.suggestion).toBeNull();
  });

  it("holds the target when a set fell short", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: history({ repsActual: [10, 9, 8] }), blockType: "hypertrophy" });
    expect(result.repsTarget).toBe(10);
    expect(result.reason).toContain("best set was 10 reps");
  });

  it("suggests the harder rung at the top of the range", () => {
    const result = prescribeBodyweight({
      exercise: pushUp,
      prior: history({ repsActual: [15, 15, 15], repsTarget: 15 }),
      blockType: "hypertrophy",
      harder: declinePushUp,
      easier: inclinePushUp,
    });
    expect(result.repsTarget).toBe(15);
    expect(result.suggestion).toEqual({ kind: "level_up", toKey: "decline_push_up" });
    expect(result.reason).toContain("Decline Push-up");
  });

  it("holds at the top with no harder rung available", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: history({ repsActual: [15, 15, 15], repsTarget: 15 }), blockType: "hypertrophy" });
    expect(result.repsTarget).toBe(15);
    expect(result.suggestion).toBeNull();
  });

  it("suggests the easier rung when the bottom of the range was a real struggle", () => {
    const result = prescribeBodyweight({
      exercise: pushUp,
      prior: history({ repsActual: [5, 4, 3], repsTarget: 8, lastRpe: 5 }),
      blockType: "hypertrophy",
      harder: declinePushUp,
      easier: inclinePushUp,
    });
    expect(result.suggestion).toEqual({ kind: "step_down", toKey: "incline_push_up" });
  });

  it("doesn't step down without a hard rating", () => {
    const result = prescribeBodyweight({
      exercise: pushUp,
      prior: history({ repsActual: [5, 4, 3], repsTarget: 8, lastRpe: null }),
      blockType: "hypertrophy",
      easier: inclinePushUp,
    });
    expect(result.suggestion).toBeNull();
  });

  it("uses the lower strength range and clamps a target carried over from hypertrophy", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: history({ repsActual: [14, 14, 14], repsTarget: 14 }), blockType: "strength" });
    expect(result.repsTarget).toBe(10);
  });

  it("keeps the same target in a deload week", () => {
    const result = prescribeBodyweight({ exercise: pushUp, prior: history({ lastRpe: 1 }), blockType: "deload" });
    expect(result.repsTarget).toBe(10);
    expect(result.reason).toContain("Deload");
  });
});

describe("prescribeBodyweight: holds", () => {
  const deadHang = exercise("dead_hang");

  it("starts at 20 seconds", () => {
    const result = prescribeBodyweight({ exercise: deadHang, prior: undefined, blockType: "hypertrophy" });
    expect(result).toEqual({ repsTarget: null, durationSecondsTarget: 20, reason: null, suggestion: null });
  });

  it("adds 5 seconds after holding the target on every set", () => {
    const result = prescribeBodyweight({
      exercise: deadHang,
      prior: history({ exerciseKey: "dead_hang", repsActual: [], secondsActual: [30, 30, 32], repsTarget: null, secondsTarget: 30 }),
      blockType: "hypertrophy",
    });
    expect(result.durationSecondsTarget).toBe(35);
    expect(result.reason).toContain("35s");
  });

  it("treats a hold logged only as reps (before holds existed) as a first time", () => {
    const result = prescribeBodyweight({
      exercise: deadHang,
      prior: history({ exerciseKey: "dead_hang", repsActual: [12, 12, 12], secondsActual: [] }),
      blockType: "hypertrophy",
    });
    expect(result.durationSecondsTarget).toBe(20);
    expect(result.reason).toBeNull();
  });
});
