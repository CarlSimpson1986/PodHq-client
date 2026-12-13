import { describe, it, expect } from "vitest";
import { dueTrialMessage } from "./trial-schedule";

const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-12-01T10:00:00.000Z");
const trial = {
  trial_activated_at: start.toISOString(),
  trial_started_at: start.toISOString(),
  trial_expires_at: new Date(start.getTime() + 10 * DAY).toISOString(),
};
const at = (days: number) => new Date(start.getTime() + days * DAY);

describe("dueTrialMessage", () => {
  it("walks a 10-day trial through its messages", () => {
    expect(dueTrialMessage(trial, at(0.1))).toBe("trial_welcome");
    expect(dueTrialMessage(trial, at(2))).toBeNull();
    expect(dueTrialMessage(trial, at(4))).toBe("trial_day4");
    expect(dueTrialMessage(trial, at(5.9))).toBe("trial_day4");
    expect(dueTrialMessage(trial, at(7))).toBeNull();
    expect(dueTrialMessage(trial, at(8))).toBe("trial_two_days_left");
    expect(dueTrialMessage(trial, at(10))).toBe("trial_ended");
    expect(dueTrialMessage(trial, at(11.9))).toBe("trial_ended");
    expect(dueTrialMessage(trial, at(12))).toBeNull();
  });

  it("nudges once a day after Start if setup isn't finished, for a week", () => {
    const pending = { trial_activated_at: start.toISOString(), trial_started_at: null, trial_expires_at: null };
    expect(dueTrialMessage(pending, at(0.5))).toBeNull();
    expect(dueTrialMessage(pending, at(1))).toBe("trial_setup_nudge");
    expect(dueTrialMessage(pending, at(7))).toBeNull();
  });

  it("sends nothing to a member who never started a trial", () => {
    expect(dueTrialMessage({ trial_activated_at: null, trial_started_at: null, trial_expires_at: null }, at(1))).toBeNull();
  });
});
