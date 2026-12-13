import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

import { findAuthUserIdByEmail } from "./find-auth-user";

describe("findAuthUserIdByEmail", () => {
  beforeEach(() => rpc.mockReset());

  it("returns the id when the email has an account", async () => {
    rpc.mockResolvedValue({ data: "11111111-1111-1111-1111-111111111111", error: null });
    await expect(findAuthUserIdByEmail("a@example.test")).resolves.toEqual({
      status: "found",
      userId: "11111111-1111-1111-1111-111111111111",
    });
    expect(rpc).toHaveBeenCalledWith("get_auth_user_id_by_email", { p_email: "a@example.test" });
  });

  it("returns not_found when there is no account", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(findAuthUserIdByEmail("b@example.test")).resolves.toEqual({ status: "not_found" });
  });

  it("returns error rather than not_found when the lookup fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    await expect(findAuthUserIdByEmail("c@example.test")).resolves.toEqual({
      status: "error",
      message: "function does not exist",
    });
  });
});
