import { describe, it, expect, beforeAll, vi } from "vitest";

vi.mock("server-only", () => ({}));

beforeAll(() => {
  process.env.GOOGLE_HEALTH_CLIENT_SECRET = "test-secret";
});

describe("wearable OAuth state", async () => {
  const { createOAuthState, verifyOAuthState } = await import("./oauth-state");

  it("round-trips the member id", () => {
    expect(verifyOAuthState(createOAuthState(166))).toBe(166);
  });

  it("rejects a changed member id", () => {
    const [, ...rest] = createOAuthState(166).split(".");
    expect(verifyOAuthState(["149", ...rest].join("."))).toBeNull();
  });

  it("rejects an expired state", () => {
    const now = Date.now();
    const state = createOAuthState(166, now);
    expect(verifyOAuthState(state, now + 11 * 60 * 1000)).toBeNull();
  });

  it("rejects garbage", () => {
    expect(verifyOAuthState("abc")).toBeNull();
    expect(verifyOAuthState("1.2.3.4")).toBeNull();
  });
});
