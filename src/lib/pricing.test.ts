import { describe, it, expect } from "vitest";
import { packPriceFor, membershipPriceFor } from "./pricing";

const plain = { foundingMember: false, hasMembership: false };
const founder = { foundingMember: true, hasMembership: false };
const subscriber = { foundingMember: false, hasMembership: true };

describe("packPriceFor", () => {
  it("charges full price to an ordinary member", () => {
    expect(packPriceFor({ priceGBP: 35, foundingPriceGBP: 29, networkEligible: false }, plain)).toBe(35);
  });

  it("uses the item's own founding price when it has one (Croydon)", () => {
    expect(packPriceFor({ priceGBP: 35, foundingPriceGBP: 29, networkEligible: false }, founder)).toBe(29);
  });

  it("keeps Hove's 20% off when an item has no founding price", () => {
    expect(packPriceFor({ priceGBP: 13.5, foundingPriceGBP: null, networkEligible: true }, founder)).toBe(10.8);
  });

  it("gives a founding member their founding price, not the bigger of two discounts", () => {
    expect(packPriceFor({ priceGBP: 25, foundingPriceGBP: 25, networkEligible: true }, { foundingMember: true, hasMembership: true })).toBe(25);
  });

  it("gives subscribers 10% off network-eligible packs only", () => {
    expect(packPriceFor({ priceGBP: 20, foundingPriceGBP: 16, networkEligible: true }, subscriber)).toBe(18);
    expect(packPriceFor({ priceGBP: 25, foundingPriceGBP: 20, networkEligible: false }, subscriber)).toBe(25);
  });
});

describe("membershipPriceFor", () => {
  it("uses the founding price for founding members when set", () => {
    expect(membershipPriceFor({ priceGBP: 95, foundingPriceGBP: 76 }, founder)).toBe(76);
  });

  it("charges founding members full price when no founding price is set (Hove's rule)", () => {
    expect(membershipPriceFor({ priceGBP: 60, foundingPriceGBP: null }, founder)).toBe(60);
  });

  it("charges ordinary members full price", () => {
    expect(membershipPriceFor({ priceGBP: 95, foundingPriceGBP: 76 }, plain)).toBe(95);
  });
});
