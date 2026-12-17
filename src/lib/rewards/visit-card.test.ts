import { describe, expect, it } from "vitest";
import { visitCard, visitCardMessage } from "./visit-card";

describe("visitCard", () => {
  it("starts empty", () => {
    expect(visitCard(0)).toEqual({ onCard: 0, toNext: 10, earned: 0 });
  });

  it("counts visits on the current card", () => {
    expect(visitCard(7)).toEqual({ onCard: 7, toNext: 3, earned: 0 });
  });

  it("resets after every 10th visit", () => {
    expect(visitCard(10)).toEqual({ onCard: 0, toNext: 10, earned: 1 });
    expect(visitCard(23)).toEqual({ onCard: 3, toNext: 7, earned: 2 });
  });

  it("never goes negative", () => {
    expect(visitCard(-4)).toEqual({ onCard: 0, toNext: 10, earned: 0 });
  });
});

describe("visitCardMessage", () => {
  it("explains the card before the first visit", () => {
    expect(visitCardMessage(visitCard(0))).toBe("Every 10 visits earns you a free session.");
  });

  it("says when a free session has just been added", () => {
    expect(visitCardMessage(visitCard(20))).toMatch(/^Free session added/);
  });

  it("counts down, singular at one", () => {
    expect(visitCardMessage(visitCard(4))).toBe("6 more visits for a free session.");
    expect(visitCardMessage(visitCard(9))).toBe("1 more visit for a free session.");
  });
});
