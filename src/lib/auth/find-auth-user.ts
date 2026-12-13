import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type FindAuthUserResult =
  | { status: "found"; userId: string }
  | { status: "not_found" }
  | { status: "error"; message: string };

/**
 * Exact lookup of an auth user's id by email across the whole shared
 * project, via podHq's get_auth_user_id_by_email() (0116, service-role
 * only). Replaces listUsers({ perPage: 1000 }) + find(), which only ever
 * saw the first 1000 users.
 */
export async function findAuthUserIdByEmail(email: string): Promise<FindAuthUserResult> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_auth_user_id_by_email", { p_email: email });
  if (error) {
    return { status: "error", message: error.message };
  }
  return typeof data === "string" && data ? { status: "found", userId: data } : { status: "not_found" };
}
