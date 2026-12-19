import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Who can start a new Fitbit / Google Health connection. podHQ admins only
 * since 2026-12-19 (Carl): until Google verifies the app, its sign-in page
 * warns that the app isn't verified, so members aren't sent there. Anyone
 * already connected stays connected. To reopen it to everyone, return true.
 */
export async function canConnectFitbit(authUserId: string): Promise<boolean> {
  const { count, error } = await createAdminClient()
    .from("users_gyms")
    .select("user_id", { count: "exact", head: true })
    .eq("user_id", authUserId)
    .eq("role", "admin");
  if (error) {
    // Hidden rather than a broken Health page.
    console.error("[fitbit] access check failed", { error: error.message });
    return false;
  }
  return (count ?? 0) > 0;
}
