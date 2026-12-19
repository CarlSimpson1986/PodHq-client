import { describe, expect, it } from "vitest";
import { isBookingBlockedForMember, isOpeningSoon, openingDateLabel } from "./gym";

const BEFORE = new Date("2026-12-20T23:59:59Z");
const OPEN = new Date("2026-12-21T00:00:00Z");

describe("isBookingBlockedForMember", () => {
  it("blocks an opening-soon gym for a normal member", () => {
    expect(isBookingBlockedForMember("Croydon", { early_access: false }, BEFORE)).toBe(true);
  });
  it("lets an early-access member book at an opening-soon gym", () => {
    expect(isBookingBlockedForMember("Croydon", { early_access: true }, BEFORE)).toBe(false);
  });
  it("opens by itself on opening day", () => {
    expect(isBookingBlockedForMember("Croydon", { early_access: false }, OPEN)).toBe(false);
  });
  it("never blocks an open gym", () => {
    expect(isBookingBlockedForMember("Hove", { early_access: false }, BEFORE)).toBe(false);
  });
});

describe("opening date", () => {
  it("reads as the UK day", () => {
    expect(openingDateLabel("Croydon")).toBe("Monday 21 December");
    expect(openingDateLabel("Hove")).toBeNull();
  });
  it("ignores names that aren't gyms", () => {
    expect(isOpeningSoon("toString", BEFORE)).toBe(false);
  });
});
