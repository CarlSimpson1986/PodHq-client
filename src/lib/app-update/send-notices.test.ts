import { describe, it, expect, vi, beforeEach } from "vitest";

interface Notice {
  id: number;
  started_at: string | null;
  finished_at?: string;
  sent_count?: number;
  failed_count?: number;
}

let notices: Notice[] = [];
let phones: { id: number; fcm_token: string }[] = [];
let firebaseReady = true;
const sentTo: string[] = [];

/** Just enough of the PostgREST builder for the calls the sender makes. */
function query(table: string) {
  let mode: "select" | "update" | "delete" = "select";
  let values: Partial<Notice> = {};
  let id: number | null = null;
  let unstartedOnly = false;
  let afterId = 0;
  let limit = Infinity;
  let ids: number[] = [];
  const builder = {
    select: () => builder,
    order: () => builder,
    update: (next: Partial<Notice>) => ((mode = "update"), (values = next), builder),
    delete: () => ((mode = "delete"), builder),
    in: (_column: string, next: number[]) => ((ids = next), builder),
    gt: (_column: string, next: number) => ((afterId = next), builder),
    limit: (next: number) => ((limit = next), builder),
    is: () => ((unstartedOnly = true), builder),
    eq: (column: string, value: number | string) => {
      if (column === "id") id = value as number;
      return builder;
    },
    then: (resolve: (result: { data: unknown; error: null }) => void) => {
      if (table === "push_device_tokens") {
        if (mode === "delete") phones = phones.filter((phone) => !ids.includes(phone.id));
        resolve({ data: phones.filter((phone) => phone.id > afterId).slice(0, limit), error: null });
        return;
      }
      const rows = notices.filter((n) => (id === null || n.id === id) && (!unstartedOnly || n.started_at === null));
      const copies = rows.map((n) => ({ ...n }));
      if (mode === "update") rows.forEach((n) => Object.assign(n, values));
      resolve({ data: copies, error: null });
    },
  };
  return builder;
}

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: query }) }));
vi.mock("@/lib/push/send", () => ({
  ensureFirebaseConfigured: () => firebaseReady,
  isDeadTokenError: (error: { code: string }) => error.code === "dead",
}));
vi.mock("firebase-admin/messaging", () => ({
  getMessaging: () => ({
    sendEachForMulticast: async ({ tokens }: { tokens: string[] }) => {
      sentTo.push(...tokens);
      return {
        responses: tokens.map((token) =>
          token.startsWith("ok") ? { success: true } : { success: false, error: { code: token } }
        ),
      };
    },
  }),
}));

import { sendQueuedUpdateNotices } from "./send-notices";

describe("sendQueuedUpdateNotices", () => {
  beforeEach(() => {
    sentTo.length = 0;
    firebaseReady = true;
    notices = [{ id: 1, started_at: null }];
    phones = [
      { id: 1, fcm_token: "ok-1" },
      { id: 2, fcm_token: "dead" },
      { id: 3, fcm_token: "busy" },
    ];
  });

  it("sends nothing when nothing is queued", async () => {
    notices = [];
    expect(await sendQueuedUpdateNotices()).toEqual({ notices: 0, sent: 0, failed: 0 });
    expect(sentTo).toEqual([]);
  });

  it("records the outcome and forgets phones that are gone", async () => {
    expect(await sendQueuedUpdateNotices()).toEqual({ notices: 1, sent: 1, failed: 1 });
    expect(notices[0]).toMatchObject({ sent_count: 1, failed_count: 1 });
    expect(notices[0].finished_at).toBeTruthy();
    expect(phones.map((phone) => phone.id)).toEqual([1, 3]);
  });

  it("sends once, however many runs overlap or follow", async () => {
    await Promise.all([sendQueuedUpdateNotices(), sendQueuedUpdateNotices()]);
    await sendQueuedUpdateNotices();
    expect(sentTo.filter((token) => token === "ok-1")).toHaveLength(1);
  });

  it("reaches every phone across batches", async () => {
    phones = Array.from({ length: 1201 }, (_, i) => ({ id: i + 1, fcm_token: `ok-${i}` }));
    expect((await sendQueuedUpdateNotices()).sent).toBe(1201);
    expect(new Set(sentTo).size).toBe(1201);
  });

  it("leaves the notice queued when Firebase isn't set up", async () => {
    firebaseReady = false;
    await expect(sendQueuedUpdateNotices()).rejects.toThrow("Firebase not configured");
    expect(notices[0].started_at).toBeNull();
  });
});
