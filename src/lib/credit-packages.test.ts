import { describe, it, expect } from "vitest";
import { canBuyPackage } from "./credit-packages";

describe("canBuyPackage", () => {
  it("keeps PT packs to PTs", () => {
    expect(canBuyPackage({ trainerOnly: true }, false)).toBe(false);
    expect(canBuyPackage({ trainerOnly: true }, true)).toBe(true);
  });

  it("lets everyone buy ordinary packs, PTs included", () => {
    expect(canBuyPackage({ trainerOnly: false }, false)).toBe(true);
    expect(canBuyPackage({ trainerOnly: false }, true)).toBe(true);
  });
});
