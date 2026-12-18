import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ rows: [] as { gym: string }[], error: null as Error | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stripe", () => ({ getStripeClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: async () => ({ data: state.rows, error: state.error }) }) }),
  }),
}));

import { getAppOnlyGymForStripeAccount } from "./stripe-config";

beforeEach(() => {
  Object.assign(state, { rows: [], error: null });
});

describe("getAppOnlyGymForStripeAccount", () => {
  it("finds an app-only gym", async () => {
    state.rows = [{ gym: "Croydon" }];
    expect(await getAppOnlyGymForStripeAccount("acct_1")).toBe("Croydon");
  });

  it("skips GymFlow gyms on Connect and unknown accounts, so nothing is counted twice", async () => {
    state.rows = [{ gym: "Berkhamsted" }];
    expect(await getAppOnlyGymForStripeAccount("acct_2")).toBeNull();
    state.rows = [];
    expect(await getAppOnlyGymForStripeAccount("acct_3")).toBeNull();
  });

  it("throws on a database error so Stripe retries", async () => {
    state.error = new Error("down");
    await expect(getAppOnlyGymForStripeAccount("acct_1")).rejects.toThrow("down");
  });
});
