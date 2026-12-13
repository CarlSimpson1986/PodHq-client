import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMemberByAuthUserId, isAccessComplete } from "@/lib/data/member";
import { checkRateLimit } from "@/lib/rate-limit";
import { unlockSchema } from "@/lib/validation/unlock";
import { distanceMeters } from "@/lib/geo";
import { isWithinUnlockWindow, unlockWindowAfterMs } from "@/lib/unlock-window";
import { markSessionStartedByBookingId } from "@/lib/coach/workout-session";
import { getStaffRecipients } from "@/lib/notifications/staff-recipients";
import { notifyFireAndForget } from "@/lib/notifications/core";
import { staffUnlockFailedEmail } from "@/lib/notifications/templates";
import { createStepTimer } from "@/lib/step-timer";

interface PdkProxyResponse {
  status: "ok" | "error";
  message?: string;
  holderId?: string;
  // podHQ's own per-step durations (ms) for this unlock.
  timings?: Record<string, number>;
}

// PDK wants separate first/last names; members.name is one free-text
// field. lastName falls back to "Member" for single-word names since PDK
// may reject an empty one.
function toNewHolder(name: string, email: string | undefined) {
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return { firstName: firstName || "Member", lastName: rest.join(" ") || "Member", email: email ?? null };
}

// Matches GymFlow's own existing requirement for general door access —
// GPS-based, hard gate (confirmed 2026-08-10, ROADMAP.md Stage 7). Not
// tamper-proof (self-reported device location, same as GymFlow's), but
// consistent with what already protects the rest of the building.
export async function POST(request: NextRequest) {
  // Per-step durations (ms), saved on the final pod_access_events row
  // (timings_ms, podHq 0117) so a slow unlock can be broken down instead
  // of guessed at. Early "blocked: ..." refusals don't record them.
  const requestStartedAt = performance.now();
  const timer = createStepTimer();
  const session = await createSessionClient();
  const {
    data: { user },
  } = await timer.time("auth", () => session.auth.getUser());

  if (!user) {
    return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = unlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }
  const { bookingId, latitude, longitude, door, gpsMs } = parsed.data;

  // Tighter than the default 100/min (checkRateLimit's fallback) — this
  // endpoint triggers a real physical door and calls Kisi's API on every
  // request. 100/min was needless headroom for a real member unlocking a
  // real door; 10/min still comfortably covers retries after a genuine
  // failure. Found in the 2026-09-07 pre-launch review.
  const rateLimit = await timer.time("rate_limit", () => checkRateLimit(user.id, "/api/unlock", 10));
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  const member = await timer.time("member", () => getMemberByAuthUserId(user.id));
  if (!member) {
    return NextResponse.json({ status: "error", message: "No member profile found." }, { status: 403 });
  }

  const admin = createAdminClient();

  // Looks up the specific booking the client identified, not "the" active
  // booking inferred from a time-window scan across all of the member's
  // bookings — that inference was non-deterministic once a member could
  // have two genuinely overlapping bookings across two different
  // resources (see 0038_pod_resources.sql). member_id + status='booked' in
  // the query itself doubles as the ownership check.
  const { data: active, error: bookingError } = await timer.time("booking", async () =>
    admin.from("bookings").select("*").eq("id", bookingId).eq("member_id", member.id).eq("status", "booked").maybeSingle()
  );

  if (bookingError) {
    return NextResponse.json({ status: "error", message: "Could not look up booking." }, { status: 500 });
  }
  if (!active) {
    return NextResponse.json({ status: "error", message: "Booking not found." }, { status: 404 });
  }

  // Fetched before the window check below — the unlock window's length
  // depends on this resource's own slot duration (30 min for Hove's
  // Recovery Room, 60 min elsewhere), not a flat assumption.
  const { data: resource, error: resourceError } = await timer.time("resource", async () =>
    admin.from("pod_resources").select("*").eq("id", active.resource_id).maybeSingle()
  );

  if (resourceError || !resource) {
    return NextResponse.json({ status: "error", message: "This door has no lock configured yet." }, { status: 500 });
  }

  const now = Date.now();
  const start = new Date(active.slot_start).getTime();
  if (!isWithinUnlockWindow(now, start, resource.slot_duration_minutes, resource.open_hour)) {
    return NextResponse.json({ status: "error", message: "No active booking right now." }, { status: 403 });
  }

  // Server-side mirror of the client-side gate in booking-grid.tsx —
  // never trust a client-side-only check for the physical door, same
  // reasoning as the location gate below.
  if (!isAccessComplete(member)) {
    await admin.from("pod_access_events").insert({
      booking_id: active.id,
      member_id: member.id,
      success: false,
      kisi_response: "blocked: access onboarding incomplete",
    });
    return NextResponse.json(
      { status: "error", message: "Finish your Access details in Profile to unlock the door." },
      { status: 403 }
    );
  }

  // Hard gate on location — see the note above the route. Only checked
  // when the resource has coordinates configured (single-gym pilot:
  // always true for Aylesbury Berryfields, but a newly added resource
  // without them yet shouldn't be unable to unlock at all). distanceToGym
  // is carried through to the pod_access_events insert below so
  // successful unlocks get the same audit trail as blocked ones.
  let distanceToGym: number | undefined;
  if (resource.latitude !== null && resource.longitude !== null) {
    if (latitude === undefined || longitude === undefined) {
      await admin.from("pod_access_events").insert({
        booking_id: active.id,
        member_id: member.id,
        success: false,
        kisi_response: "blocked: no location provided",
      });
      return NextResponse.json(
        { status: "error", message: "Turn on location services to unlock the door." },
        { status: 403 }
      );
    }

    distanceToGym = distanceMeters(
      { latitude, longitude },
      { latitude: resource.latitude, longitude: resource.longitude }
    );

    if (distanceToGym > resource.unlock_radius_meters) {
      await admin.from("pod_access_events").insert({
        booking_id: active.id,
        member_id: member.id,
        success: false,
        kisi_response: `blocked: too far (${Math.round(distanceToGym)}m > ${resource.unlock_radius_meters}m)`,
        reported_latitude: latitude,
        reported_longitude: longitude,
        distance_meters: distanceToGym,
      });
      return NextResponse.json(
        { status: "error", message: "You need to be at the gym to unlock the door." },
        { status: 403 }
      );
    }
  }

  // PDK (ProdataKey) resources — Brighton and Fairford Leys. First real
  // integration built and live-tested 2026-09-18: podhq-client never
  // holds PDK's client_id/secret itself (those live only in podHQ — see
  // that session's own design note on centralizing third-party
  // credentials), so this proxies the actual PDK call through podHQ's
  // internal /api/pdk/unlock endpoint instead of calling PDK directly.
  let success = false;
  let kisiResponse: string;
  let podhqSteps: Record<string, number> | undefined;

  // The main entrance only exists for a PDK resource that declares one
  // (Hove, 0105) — anywhere else "entrance" is a client bug, not a door to
  // fall back on.
  if (door === "entrance" && (resource.access_provider !== "pdk" || !resource.provider_config?.entranceDeviceId)) {
    return NextResponse.json({ status: "error", message: "This booking has no main door to open." }, { status: 400 });
  }
  const doorLabel = door === "entrance" ? "Main door" : resource.label;

  if (resource.access_provider === "pdk") {
    if (!resource.provider_config?.systemId || !resource.provider_config?.cloudNodeId || !resource.provider_config?.deviceId) {
      await admin.from("pod_access_events").insert({
        booking_id: active.id,
        member_id: member.id,
        success: false,
        kisi_response: "blocked: resource missing PDK provider_config",
        reported_latitude: latitude ?? null,
        reported_longitude: longitude ?? null,
        distance_meters: distanceToGym ?? null,
      });
      return NextResponse.json({ status: "error", message: "This door isn't set up yet — contact staff." }, { status: 500 });
    }
    const podhqBaseUrl = process.env.PODHQ_BASE_URL;
    const proxySecret = process.env.PDK_PROXY_SECRET;
    if (!podhqBaseUrl || !proxySecret) {
      throw new Error("PODHQ_BASE_URL / PDK_PROXY_SECRET is not configured");
    }

    try {
      const proxyStartedAt = performance.now();
      const res = await fetch(`${podhqBaseUrl.replace(/\/$/, "")}/api/pdk/unlock`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${proxySecret}`,
          "Content-Type": "application/json",
        },
        // No pdk_holder_id yet (every member's first unlock at a PDK gym)
        // — podHQ creates their PDK holder on the spot and returns its ID,
        // saved below. Nobody has to be linked by hand in PDK's dashboard.
        body: JSON.stringify({
          systemId: resource.provider_config.systemId,
          cloudNodeId: resource.provider_config.cloudNodeId,
          deviceId: door === "entrance" ? resource.provider_config.entranceDeviceId : resource.provider_config.deviceId,
          ...(member.pdk_holder_id ? { holderId: member.pdk_holder_id } : { newHolder: toNewHolder(member.name, user.email) }),
          // When this booking's unlock window closes — at gyms where our
          // app owns the PDK access group (Hove, podHq 0107), podHQ takes
          // the member back out of it then.
          accessUntil: new Date(start + unlockWindowAfterMs(resource.slot_duration_minutes)).toISOString(),
          // This room's PDK group (podHq 0114: Hove's Gym and Recovery
          // rooms use "Gym Access"/"Recovery Access"); podHQ falls back to
          // "Booking Access" when it's not set.
          ...(typeof resource.provider_config.accessGroup === "string"
            ? { accessGroup: resource.provider_config.accessGroup }
            : {}),
        }),
        // Same reasoning as Kisi's own timeout below — a hanging proxy
        // call shouldn't leave a member waiting indefinitely at the door.
        // Longer than Kisi's 10s: a first unlock chains several PDK calls
        // (token, holder lookup/create, group add) plus one 2s retry.
        signal: AbortSignal.timeout(25000),
      });
      const payload: PdkProxyResponse = await res.json().catch(() => ({ status: "error", message: `${res.status} (non-JSON response)` }));
      timer.timings.podhq = Math.round(performance.now() - proxyStartedAt);
      podhqSteps = payload.timings;
      // Saved even when the unlock itself failed — the holder may still
      // have been created, and a retry must reuse it, not create another.
      if (!member.pdk_holder_id && payload.holderId) {
        await admin.from("members").update({ pdk_holder_id: payload.holderId }).eq("id", member.id);
      }
      success = res.ok;
      kisiResponse = success ? "200 OK (via podHQ/PDK)" : `${res.status}: ${payload.message ?? ""}`;
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      kisiResponse = timedOut ? "podHQ proxy request timed out after 10s" : `podHQ proxy request failed: ${err instanceof Error ? err.message : String(err)}`;
    }
    // Both doors log against the same booking — prefixed so the Access
    // log can tell a main-door tap from a room-door one.
    if (door === "entrance") kisiResponse = `main door: ${kisiResponse}`;
  } else {
    if (!resource.kisi_lock_id) {
      await admin.from("pod_access_events").insert({
        booking_id: active.id,
        member_id: member.id,
        success: false,
        kisi_response: "blocked: no Kisi lock configured for this resource",
        reported_latitude: latitude ?? null,
        reported_longitude: longitude ?? null,
        distance_meters: distanceToGym ?? null,
      });
      return NextResponse.json({ status: "error", message: "This door isn't set up yet — contact staff." }, { status: 500 });
    }

    const kisiKey = process.env.KISI_API_KEY;
    if (!kisiKey) {
      throw new Error("KISI_API_KEY is not configured");
    }

    // Wrapped: a thrown error here (network failure, DNS, timeout) used to
    // skip the pod_access_events insert below entirely, leaving a failed
    // unlock attempt with zero audit trail — found live when an attempt
    // failed and the log had nothing to show for it.
    const kisiStartedAt = performance.now();
    try {
      const res = await fetch(`https://api.kisi.io/locks/${resource.kisi_lock_id}/unlock`, {
        method: "POST",
        headers: {
          Authorization: `KISI-LOGIN ${kisiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        // Found in the 2026-09-07 pre-launch review: no timeout meant a
        // hanging Kisi API left a member standing at the door waiting on a
        // request that might never resolve, instead of failing fast so they
        // can retry. 10s comfortably covers a normal round trip.
        signal: AbortSignal.timeout(10000),
      });
      success = res.ok;
      kisiResponse = success ? "200 OK" : `${res.status} ${res.statusText}: ${await res.text()}`;
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      kisiResponse = timedOut ? "request timed out after 10s" : `request failed: ${err instanceof Error ? err.message : String(err)}`;
    }
    timer.timings.kisi = Math.round(performance.now() - kisiStartedAt);
  }

  const accessEvent = {
    booking_id: active.id,
    member_id: member.id,
    success,
    kisi_response: kisiResponse,
    reported_latitude: latitude ?? null,
    reported_longitude: longitude ?? null,
    distance_meters: distanceToGym ?? null,
  };
  const { error: eventError } = await admin.from("pod_access_events").insert({
    ...accessEvent,
    timings_ms: {
      ...(gpsMs !== undefined ? { gps: gpsMs } : {}),
      ...timer.timings,
      ...(podhqSteps ? { podhq_steps: podhqSteps } : {}),
      total: Math.round(performance.now() - requestStartedAt),
    },
  });
  // The timings are diagnostics; the audit row itself must never be lost
  // to them (e.g. timings_ms missing because 0117 hasn't run yet).
  if (eventError) {
    console.error("[unlock] access event insert with timings failed, retrying without", { error: eventError.message });
    await admin.from("pod_access_events").insert(accessEvent);
  }

  // Ties the overall session timer to the moment the member is genuinely
  // in the pod, not whenever they happen to open the workout tab — see
  // markSessionStartedByBookingId's own comment. Best-effort: a failure
  // here must never turn a real, successful door unlock into an error
  // response. The main door doesn't count — a member can be let into the
  // building before their room's own door.
  if (success && door === "room") {
    try {
      await markSessionStartedByBookingId(active.id);
    } catch (err) {
      console.error("[unlock] failed to mark session started", { error: err instanceof Error ? err.message : err });
    }
  }

  if (!success) {
    await alertStaffOfDoorFailure(admin, {
      bookingId: active.id,
      slotStart: active.slot_start,
      memberName: member.name,
      mobile: member.mobile_number,
      memberId: member.id,
      gym: resource.gym,
      doorLabel,
      detail: kisiResponse,
    });
    return NextResponse.json({ status: "error", message: "Unlock failed. Try again." }, { status: 502 });
  }

  return NextResponse.json({ status: "ok" });
}

// Emails the gym's owner(s)/admins when the door system itself failed —
// only on the booking's first such failure (the row just inserted above
// is counted), so a member retrying at the door doesn't send one email
// per tap. "blocked: ..." rows are this app's own refusals (no booking,
// too far, etc.), not door faults, and never alert.
async function alertStaffOfDoorFailure(
  admin: ReturnType<typeof createAdminClient>,
  input: {
    bookingId: number;
    slotStart: string;
    memberName: string;
    mobile: string | null;
    memberId: number;
    gym: string;
    doorLabel: string;
    detail: string;
  }
): Promise<void> {
  const { count, error } = await admin
    .from("pod_access_events")
    .select("id", { count: "exact", head: true })
    .eq("booking_id", input.bookingId)
    .eq("success", false)
    .not("kisi_response", "like", "blocked:%");
  if (error || count !== 1) return;

  const staffEmails = await getStaffRecipients(input.gym);
  const { subject, html } = staffUnlockFailedEmail(input);
  for (const to of staffEmails) {
    await notifyFireAndForget({ eventType: "staff_unlock_failed", to, subject, html, gym: input.gym, memberId: input.memberId });
  }
}

