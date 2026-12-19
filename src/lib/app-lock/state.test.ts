import { describe, expect, it } from "vitest";
import { RELOCK_AFTER_MS, hasSessionCookie, shouldLock } from "./state";

const NOW = 1_800_000_000_000;

describe("shouldLock", () => {
  it("locks on a fresh open", () => {
    expect(shouldLock({ unlocked: false, leftAt: null }, NOW)).toBe(true);
  });

  it("stays open while the app is in use", () => {
    expect(shouldLock({ unlocked: true, leftAt: null }, NOW)).toBe(false);
  });

  it("stays open after a short time away", () => {
    expect(shouldLock({ unlocked: true, leftAt: NOW - RELOCK_AFTER_MS + 1 }, NOW)).toBe(false);
  });

  it("locks after five minutes away", () => {
    expect(shouldLock({ unlocked: true, leftAt: NOW - RELOCK_AFTER_MS }, NOW)).toBe(true);
  });

  it("locks if the clock went backwards", () => {
    expect(shouldLock({ unlocked: true, leftAt: NOW + 1 }, NOW)).toBe(true);
  });
});

describe("hasSessionCookie", () => {
  it("finds whole and chunked session cookies", () => {
    expect(hasSessionCookie(["mfp-app-lock", "sb-abc-auth-token"])).toBe(true);
    expect(hasSessionCookie(["sb-abc-auth-token.0", "sb-abc-auth-token.1"])).toBe(true);
  });

  it("ignores the sign-in verifier and other cookies", () => {
    expect(hasSessionCookie(["sb-abc-auth-token-code-verifier", "guest-gym"])).toBe(false);
  });
});
