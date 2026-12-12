import { describe, expect, it } from "vitest";
import { accessDoneHref, accessStepHref, firstIncompleteStep, safeNextPath, type AccessFields } from "./access-flow";

const complete: AccessFields = {
  mobile_number: "07700900000",
  gender: "Male",
  address_line1: "1 High St",
  address_city: "Hove",
  address_postcode: "BN3 1AA",
  waiver_signed_at: "2026-12-12T10:00:00Z",
};

describe("firstIncompleteStep", () => {
  it("is null when everything is done", () => expect(firstIncompleteStep(complete)).toBeNull());
  it("starts at contact when mobile or gender is missing", () => {
    expect(firstIncompleteStep({ ...complete, mobile_number: null })).toBe("contact");
    expect(firstIncompleteStep({ ...complete, gender: "" })).toBe("contact");
  });
  it("skips to address when contact is done", () =>
    expect(firstIncompleteStep({ ...complete, address_postcode: null, waiver_signed_at: null })).toBe("address"));
  it("skips to the waiver when only that is missing", () =>
    expect(firstIncompleteStep({ ...complete, waiver_signed_at: null })).toBe("waiver"));
});

describe("safeNextPath", () => {
  it("allows same-site paths", () => expect(safeNextPath("/bookings")).toBe("/bookings"));
  it("rejects other sites and junk", () => {
    expect(safeNextPath("//evil.com")).toBeNull();
    expect(safeNextPath("/\\evil.com")).toBeNull();
    expect(safeNextPath("https://evil.com")).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(undefined)).toBeNull();
  });
});

describe("hrefs", () => {
  it("carries next through the steps", () => {
    expect(accessStepHref("waiver", "/bookings")).toBe("/access/waiver?next=%2Fbookings");
    expect(accessStepHref("address", null)).toBe("/access/address");
  });
  it("finishes where the member came from, else Profile", () => {
    expect(accessDoneHref("/")).toBe("/");
    expect(accessDoneHref(null)).toBe("/profile?access=complete");
  });
});
