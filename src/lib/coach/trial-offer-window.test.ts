import { describe, it, expect } from "vitest";
import { trialOfferEndsAt } from "./trial-offer-window";

const DAY = 24 * 60 * 60 * 1000;
const expires = new Date("2026-12-11T10:00:00.000Z");
const member = { trial_started_at: "2026-12-01T10:00:00.000Z", trial_expires_at: expires.toISOString() };

describe("trialOfferEndsAt", () => {
  it("runs for 7 days from the end of the trial", () => {
    expect(trialOfferEndsAt(member, new Date(expires.getTime() - 1))).toBeNull();
    expect(trialOfferEndsAt(member, expires)?.toISOString()).toBe(new Date(expires.getTime() + 7 * DAY).toISOString());
    expect(trialOfferEndsAt(member, new Date(expires.getTime() + 7 * DAY - 1))).not.toBeNull();
    expect(trialOfferEndsAt(member, new Date(expires.getTime() + 7 * DAY))).toBeNull();
  });

  it("needs a started trial", () => {
    expect(trialOfferEndsAt({ trial_started_at: null, trial_expires_at: null }, expires)).toBeNull();
  });
});
