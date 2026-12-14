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

  it("sends nothing to a never-started member without a signup date", () => {
    expect(dueTrialMessage({ trial_activated_at: null, trial_started_at: null, trial_expires_at: null }, at(1))).toBeNull();
  });

  it("invites a member who signed up but never tapped Start, then reminds once", () => {
    const signedUp = { trial_activated_at: null, trial_started_at: null, trial_expires_at: null, created_at: start.toISOString() };
    expect(dueTrialMessage(signedUp, at(0.5))).toBeNull();
    expect(dueTrialMessage(signedUp, at(1))).toBe("trial_invite");
    expect(dueTrialMessage(signedUp, at(2.9))).toBe("trial_invite");
    expect(dueTrialMessage(signedUp, at(4))).toBeNull();
    expect(dueTrialMessage(signedUp, at(5))).toBe("trial_invite_reminder");
    expect(dueTrialMessage(signedUp, at(9.9))).toBe("trial_invite_reminder");
    expect(dueTrialMessage(signedUp, at(10))).toBeNull();
  });

  it("stops inviting once the member taps Start", () => {
    const tapped = { trial_activated_at: at(0.5).toISOString(), trial_started_at: null, trial_expires_at: null, created_at: start.toISOString() };
    expect(dueTrialMessage(tapped, at(1))).toBeNull();
    expect(dueTrialMessage(tapped, at(1.5))).toBe("trial_setup_nudge");
  });
});
