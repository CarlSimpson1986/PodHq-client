import { describe, expect, it } from "vitest";
import { firstName } from "./names";

describe("firstName", () => {
  it("takes the first word", () => expect(firstName("Carl Simpson")).toBe("Carl"));
  it("trims and collapses spaces", () => expect(firstName("  Sahir   Khan ")).toBe("Sahir"));
  it("returns null for blank", () => {
    expect(firstName("   ")).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});
