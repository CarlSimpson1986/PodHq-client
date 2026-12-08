import { describe, expect, it } from "vitest";
import { isBookingBlockedForMember } from "./gym";

describe("isBookingBlockedForMember", () => {
  it("blocks an opening-soon gym for a normal member", () => {
    expect(isBookingBlockedForMember("Croydon", { early_access: false })).toBe(true);
  });
  it("lets an early-access member book at an opening-soon gym", () => {
    expect(isBookingBlockedForMember("Croydon", { early_access: true })).toBe(false);
  });
  it("never blocks an open gym", () => {
    expect(isBookingBlockedForMember("Hove", { early_access: false })).toBe(false);
  });
});
