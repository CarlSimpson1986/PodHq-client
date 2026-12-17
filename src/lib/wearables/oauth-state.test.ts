import { describe, it, expect, beforeAll, vi } from "vitest";

vi.mock("server-only", () => ({}));

beforeAll(() => {
  process.env.GOOGLE_HEALTH_CLIENT_SECRET = "test-secret";
});

describe("wearable OAuth state", async () => {
  const { createOAuthState, verifyOAuthState, oauthStateProblem } = await import("./oauth-state");

  it("round-trips the member id and where it started", () => {
    expect(verifyOAuthState(createOAuthState(166))).toEqual({ memberId: 166, client: "web" });
    expect(verifyOAuthState(createOAuthState(166, "app"))).toEqual({ memberId: 166, client: "app" });
  });

  it("rejects a changed member id", () => {
    const [, ...rest] = createOAuthState(166).split(".");
    expect(verifyOAuthState(["149", ...rest].join("."))).toBeNull();
    expect(oauthStateProblem(["149", ...rest].join("."))).toBe("bad_signature");
  });

  it("rejects a changed client", () => {
    const parts = createOAuthState(166, "web").split(".");
    parts[3] = "app";
    expect(oauthStateProblem(parts.join("."))).toBe("bad_signature");
  });

  it("rejects an expired state after 30 minutes, not before", () => {
    const now = Date.now();
    const state = createOAuthState(166, "app", now);
    expect(verifyOAuthState(state, now + 29 * 60 * 1000)).not.toBeNull();
    expect(verifyOAuthState(state, now + 31 * 60 * 1000)).toBeNull();
    expect(oauthStateProblem(state, now + 31 * 60 * 1000)).toBe("expired");
  });

  it("rejects garbage and a missing state", () => {
    expect(oauthStateProblem("")).toBe("missing");
    expect(verifyOAuthState("abc")).toBeNull();
    expect(verifyOAuthState("1.2.3.4.5")).toBeNull();
  });
});
