import "server-only";
import { getMessaging } from "firebase-admin/messaging";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureFirebaseConfigured, isDeadTokenError } from "@/lib/push/send";

// Firebase's own limit for one batch.
const BATCH_SIZE = 500;

interface SendNoticesResult {
  notices: number;
  sent: number;
  failed: number;
}

/**
 * Sends any update announcement queued in podHQ Admin (app_update_notices)
 * to every Android phone with notifications on. Each notice is claimed
 * before anything is sent, so overlapping runs can't send it twice; a run
 * that dies part-way is left unfinished rather than resent to everyone.
 * Reads phone tokens only, never who they belong to.
 */
export async function sendQueuedUpdateNotices(): Promise<SendNoticesResult> {
  const result: SendNoticesResult = { notices: 0, sent: 0, failed: 0 };
  const admin = createAdminClient();

  const { data: queued, error } = await admin
    .from("app_update_notices")
    .select("id")
    .eq("platform", "android")
    .is("started_at", null)
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  if (!queued || queued.length === 0) return result;

  // Checked before claiming, so a missing key leaves the notice queued.
  if (!ensureFirebaseConfigured()) throw new Error("Firebase not configured");

  for (const notice of queued as { id: number }[]) {
    const { data: claimed, error: claimError } = await admin
      .from("app_update_notices")
      .update({ started_at: new Date().toISOString() })
      .eq("id", notice.id)
      .is("started_at", null)
      .select("id");
    if (claimError) throw new Error(claimError.message);
    if (!claimed || claimed.length === 0) continue;

    const { sent, failed } = await sendToAndroidPhones(admin);
    const { error: finishError } = await admin
      .from("app_update_notices")
      .update({ finished_at: new Date().toISOString(), sent_count: sent, failed_count: failed })
      .eq("id", notice.id);
    if (finishError) throw new Error(finishError.message);

    result.notices += 1;
    result.sent += sent;
    result.failed += failed;
  }
  return result;
}

async function sendToAndroidPhones(admin: ReturnType<typeof createAdminClient>) {
  let sent = 0;
  let failed = 0;
  let afterId = 0;
  for (;;) {
    // Paged by id rather than offset: dead tokens are deleted as we go.
    const { data, error } = await admin
      .from("push_device_tokens")
      .select("id, fcm_token")
      .eq("platform", "android")
      .gt("id", afterId)
      .order("id", { ascending: true })
      .limit(BATCH_SIZE);
    if (error) throw new Error(error.message);
    const phones = (data ?? []) as { id: number; fcm_token: string }[];
    if (phones.length === 0) break;
    afterId = phones[phones.length - 1].id;

    const batch = await getMessaging().sendEachForMulticast({
      tokens: phones.map((phone) => phone.fcm_token),
      notification: {
        title: "A new version of My Fit Pod is out",
        body: "Tap to check you're up to date.",
      },
      data: { url: "/" },
    });

    const deadIds: number[] = [];
    batch.responses.forEach((response, i) => {
      if (response.success) sent += 1;
      else if (isDeadTokenError(response.error)) deadIds.push(phones[i].id);
      else failed += 1;
    });
    if (deadIds.length > 0) {
      const { error: deleteError } = await admin.from("push_device_tokens").delete().in("id", deadIds);
      if (deleteError) console.error("[app-update] failed to remove dead tokens", { error: deleteError.message });
    }
    if (phones.length < BATCH_SIZE) break;
  }
  return { sent, failed };
}
