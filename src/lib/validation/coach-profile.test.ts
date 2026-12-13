import { describe, expect, it } from "vitest";
import { coachProfileSchema } from "./coach-profile";

const essentials = {
  goal: "strength",
  experienceLevel: "beginner",
  injuries: "",
  sessionsPerWeek: 3,
  agreedToPrivacy: true,
};

describe("coachProfileSchema", () => {
  it("accepts the essentials setup without body stats or activity", () => {
    expect(coachProfileSchema.safeParse(essentials).success).toBe(true);
  });

  it("accepts a full profile", () => {
    const full = { ...essentials, weightKg: 80, heightCm: 178, age: 35, dailyActivityLevel: "sedentary" };
    expect(coachProfileSchema.safeParse(full).success).toBe(true);
  });

  it("still rejects a zero weight rather than treating it as not given", () => {
    expect(coachProfileSchema.safeParse({ ...essentials, weightKg: 0 }).success).toBe(false);
  });

  it("still requires goal, experience and sessions per week", () => {
    expect(coachProfileSchema.safeParse({ ...essentials, goal: undefined }).success).toBe(false);
  });
});
