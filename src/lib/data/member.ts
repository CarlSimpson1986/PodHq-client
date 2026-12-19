import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { londonMidnight, addLondonDays } from "@/lib/london-time";

export interface Member {
  id: number;
  auth_user_id: string;
  gym: string;
  name: string;
  mobile_number: string | null;
  gender: string | null;
  address_line1: string | null;
  address_line2: string | null;
  address_city: string | null;
  address_postcode: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  waiver_signed_name: string | null;
  waiver_signed_at: string | null;
  // Non-null timestamp is "accepted", same shape as waiver_signed_at.
  // Gates Pod Coach specifically (see hasAcceptedPrivacyPolicy below),
  // not general Access — separate from isAccessComplete's waiver gate.
  privacy_policy_accepted_at: string | null;
  // Hove's Founding Member offer — staff-granted in podHq (member profile
  // page), never automatic here. Grants 20% off every PAYG purchase; see
  // podHq's 0043_founding_member.sql.
  founding_member: boolean;
  // Staff-granted in podHq (member profile page): lets this member book
  // and waitlist at a gym still in OPENING_SOON_GYMS, e.g. the owner
  // testing before launch. See podHq's 0113_member_early_access.sql.
  early_access: boolean;
  // Staff-granted in podHq once their insurance is checked: lets this
  // member see and buy PT packs. See podHq's 0128_trainer_only_packs.sql.
  is_trainer: boolean;
  // Set once the home-screen guided tour (driver.js) has been shown —
  // null means "never seen it", so it auto-launches once per member
  // regardless of device, then stays off. See 0045_member_tour.sql.
  tour_completed_at: string | null;
  // 10-day (was 7) free AI Coach trial (Hove beta) — see 0047_member_trial.sql for
  // what each of the three stamps means. trial_activated_at alone means
  // "tapped Start my free trial but hasn't finished onboarding yet";
  // trial_started_at/trial_expires_at are only set once, when Pod Coach
  // onboarding actually completes (see the hook in
  // api/member/coach-profile/route.ts).
  trial_activated_at: string | null;
  trial_started_at: string | null;
  trial_expires_at: string | null;
  // Multi-site leaderboard (2026-08-25) — off by default; a member's
  // name/attendance/steps never appear to anyone else until they turn
  // this on themselves. See src/lib/coach/leaderboard.ts.
  leaderboard_opt_in: boolean;
  // Links this member to their PDK (ProdataKey) holder record — only set
  // for members at PDK-provider gyms. Set automatically on the member's
  // first unlock there (api/unlock/route.ts → podHQ's /api/pdk/unlock
  // creates the holder and returns its ID).
  pdk_holder_id: string | null;
}

// Gate for the physical door Unlock only (not booking/credits) — a member
// can still browse and book while completing this, but can't unlock until
// all three onboarding steps (contact, address, waiver) are done.
export function isAccessComplete(member: Member): boolean {
  return Boolean(
    member.mobile_number &&
      member.gender &&
      member.address_line1 &&
      member.address_city &&
      member.address_postcode &&
      member.waiver_signed_at
  );
}

// Gate for Pod Coach specifically (chat, and Connect Health Connect/
// Fitbit) — see privacy-policy.ts Section 8 / migration 0080's comment.
export function hasAcceptedPrivacyPolicy(member: Member): boolean {
  return Boolean(member.privacy_policy_accepted_at);
}

export interface Booking {
  id: number;
  member_id: number;
  gym: string;
  resource_id: number;
  slot_start: string;
  status: "booked" | "cancelled" | "completed" | "no_show";
}

// One row per bookable resource — a gym can have more than one (see
// podHq's pod_resources, 0038_pod_resources.sql). creditType/
// accessProvider are plain strings here, not a closed TS union yet —
// Milestone 1 (Berkhamsted) never produces anything but 'pod'/'kisi'.
export interface PodResource {
  id: number;
  gym: string;
  resourceKey: string;
  label: string;
  creditType: string;
  slotDurationMinutes: number;
  accessProvider: string;
  // True when the resource has coordinates, i.e. unlock/route.ts will
  // enforce its GPS gate — the Unlock buttons only ask the phone for a
  // location fix (slow indoors, up to 10s) when this is true.
  requiresLocation: boolean;
  // True when the resource sits behind a shared main door the member also
  // opens through the app (Hove, podHq 0105) — the booking then shows a
  // separate "Open main door" button above the room's own.
  hasEntranceDoor: boolean;
  podCapacity: number;
  openHour: number;
  closeHour: number;
}

export interface Membership {
  id: number;
  member_id: number;
  tier_id: string;
  tier_name: string;
  credits_per_period: number;
  stripe_subscription_id: string;
  status: "active" | "past_due" | "canceled";
  current_period_end: string | null;
}

// Verify the session with the caller's own client first (already done by
// every route/page that calls this), then query via the service-role
// client — matches podHq's documented lesson: never rely on RLS's
// auth.uid() as the actual authorization check, it has a real token-refresh
// timing gap that reads as "no data" rather than an error.
export async function getMemberByAuthUserId(authUserId: string): Promise<Member | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("members")
    .select("*")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

// Summed in Postgres via get_credit_balance() rather than pulling every
// ledger row and summing in JS — credits is append-only (one row per
// booking/purchase/renewal), so a long-tenured member's row count isn't
// bounded, and PostgREST silently truncates any single request past 1000
// rows. A truncated ledger fetch would mean a genuinely wrong balance,
// not just an incomplete list — this RPC returns one number regardless
// of how large the ledger gets, same pattern create_booking() already
// uses internally for its own balance check.
// creditType defaults to 'pod' — Milestone 1 never needs anything else;
// Brighton's Recovery-credit balance display passes it explicitly once
// that resource type exists.
export async function getCreditBalance(memberId: number, creditType = "pod"): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_credit_balance", { p_member_id: memberId, p_credit_type: creditType });

  if (error) throw new Error(error.message);
  return data ?? 0;
}

// Cross-gym PAYG top-up credit (2026-08-26) lives in the same ledger
// under `<creditType>_network` — a PAYG top-up bought while the member
// has an active membership (see the Stripe webhook route), spendable at
// any gym, vs. the base type staying home-gym-only for a member with a
// membership. See podHq's 0064_pod_network_credit.sql for the full
// create_booking()/cancel_booking() logic this backs.
export function networkCreditType(creditType: string): string {
  return `${creditType}_network`;
}

// Total credits of a type the member holds, regardless of which type is
// actually spendable in a given context — for a general "you have N
// credits" headline (the Home page), not the more precise, context-aware
// number /book shows (which depends on the viewed gym and membership
// status, since only one of the two types may be spendable there).
export async function getTotalCreditBalance(memberId: number, creditType = "pod"): Promise<number> {
  const [homeBalance, networkBalance] = await Promise.all([
    getCreditBalance(memberId, creditType),
    getCreditBalance(memberId, networkCreditType(creditType)),
  ]);
  return homeBalance + networkBalance;
}

export async function getActiveMembership(memberId: number): Promise<Membership | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("memberships")
    .select("*")
    .eq("member_id", memberId)
    .eq("status", "active")
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

// AI Coach access (Hove beta): an active trial or any active paid
// membership grants the identical feature set — Silver/Gold/Platinum
// differ only by session-count allocation, not by AI Coach access, so
// this deliberately doesn't inspect which tier the membership is.
export async function hasPremium(member: Member): Promise<boolean> {
  if (member.trial_expires_at && new Date(member.trial_expires_at) > new Date()) {
    return true;
  }
  const membership = await getActiveMembership(member.id);
  return membership !== null;
}

// 65 min after slot_start (1hr slot + 5min grace) — matches
// bookings-view.tsx's own unlock-window grace period, so a booking that
// already started doesn't drop off Home right as the member arrives to
// actually unlock it.
const UNLOCK_WINDOW_AFTER_MS = 65 * 60 * 1000;

export async function getNextUpcomingBooking(memberId: number): Promise<Booking | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("bookings")
    .select("*")
    .eq("member_id", memberId)
    .eq("status", "booked")
    .gte("slot_start", new Date(Date.now() - UNLOCK_WINDOW_AFTER_MS).toISOString())
    .order("slot_start", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

// Today's booking for Home's "Today's Mission" card — deliberately
// narrower than getNextUpcomingBooking above (which can return a booking
// days away, and never a past one): only a slot that actually falls on
// today's Europe/London calendar day counts as "today's workout" here,
// completed or not.
export async function getTodayBookingForMember(memberId: number, gym: string): Promise<Booking | null> {
  const admin = createAdminClient();
  const startOfDay = londonMidnight(new Date());
  const endOfDay = addLondonDays(startOfDay, 1);

  const { data, error } = await admin
    .from("bookings")
    .select("*")
    .eq("member_id", memberId)
    .eq("gym", gym)
    .in("status", ["booked", "completed"])
    .gte("slot_start", startOfDay.toISOString())
    .lt("slot_start", endOfDay.toISOString())
    .order("slot_start", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

// Every booking this member has ever made, most recent slot first — small
// enough at pilot scale to fetch in one go and split into upcoming/past
// client-side, rather than two separate queries with fragile PostgREST
// filter-string construction for the "past" side's OR condition. Capped
// at 500 (most recent) rather than genuinely unbounded — a member visiting
// 3x/week for 3+ years would eventually approach PostgREST's silent
// 1000-row truncation cap otherwise. 500 is well beyond what this page's
// flat Upcoming/Past list is actually useful for browsing; a member who
// needs true full history beyond that is a real-pagination UI change, not
// a one-line fix.
export async function getAllMemberBookings(memberId: number): Promise<Booking[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("bookings")
    .select("*")
    .eq("member_id", memberId)
    .order("slot_start", { ascending: false })
    .limit(500);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface MemberWaitlistSlot {
  slotStart: string;
  resourceId: number;
}

// Slots this member is currently queued for (waiting or already offered) —
// small, member-scoped, no pagination concern. Used by /book to show
// "On waitlist" instead of "Join waitlist" on a slot they've already queued
// for. Includes resourceId — two resources can share a slot_start, and
// being queued on one must not show as "on waitlist" for the other.
export async function getMemberWaitlistSlots(memberId: number): Promise<MemberWaitlistSlot[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("waitlist_entries")
    .select("slot_start, resource_id")
    .eq("member_id", memberId)
    .in("status", ["waiting", "offered"]);

  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ slotStart: r.slot_start as string, resourceId: r.resource_id as number }));
}

export interface ActiveReservation {
  slot_start: string;
  member_id: number;
  resource_id: number;
}

// Slots on this day currently held for a specific waitlisted member (an
// active, non-expired offer) — used by /book so a slot with genuine
// physical space still shows as unavailable to everyone except the person
// it's actually reserved for, rather than a plain clickable "Book" that
// would only 409 for anyone else who tries it. Mirrors the same
// "computed, not stored" reservation check create_booking() itself uses
// (offer_expires_at checked live, never a stale cached status). Includes
// resource_id — a gym with more than one resource can have the same
// slot_start reserved on one resource but free on another.
export async function getActiveReservationsForDate(gym: string, date: Date): Promise<ActiveReservation[]> {
  const admin = createAdminClient();
  const startOfDay = londonMidnight(date);
  const endOfDay = addLondonDays(startOfDay, 1);

  const { data, error } = await admin
    .from("waitlist_entries")
    .select("slot_start, member_id, resource_id")
    .eq("gym", gym)
    .eq("status", "offered")
    .gt("offer_expires_at", new Date().toISOString())
    .gte("slot_start", startOfDay.toISOString())
    .lt("slot_start", endOfDay.toISOString());

  if (error) throw new Error(error.message);
  return (data ?? []) as ActiveReservation[];
}

export async function getBookingsForDate(gym: string, date: Date): Promise<Booking[]> {
  const admin = createAdminClient();
  const startOfDay = londonMidnight(date);
  const endOfDay = addLondonDays(startOfDay, 1);

  const { data, error } = await admin
    .from("bookings")
    .select("*")
    .eq("gym", gym)
    .eq("status", "booked")
    .gte("slot_start", startOfDay.toISOString())
    .lt("slot_start", endOfDay.toISOString())
    .order("slot_start", { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

const POD_RESOURCE_COLUMNS =
  "id, gym, resource_key, label, credit_type, slot_duration_minutes, access_provider, provider_config, latitude, longitude, pod_capacity, open_hour, close_hour";

interface PodResourceRow {
  id: number;
  gym: string;
  resource_key: string;
  label: string;
  credit_type: string;
  slot_duration_minutes: number;
  access_provider: string;
  provider_config: { entranceDeviceId?: string } | null;
  latitude: number | null;
  longitude: number | null;
  pod_capacity: number;
  open_hour: number;
  close_hour: number;
}

function toPodResource(row: PodResourceRow): PodResource {
  return {
    id: row.id,
    gym: row.gym,
    resourceKey: row.resource_key,
    label: row.label,
    creditType: row.credit_type,
    slotDurationMinutes: row.slot_duration_minutes,
    accessProvider: row.access_provider,
    requiresLocation: row.latitude !== null && row.longitude !== null,
    hasEntranceDoor: row.access_provider === "pdk" && !!row.provider_config?.entranceDeviceId,
    podCapacity: row.pod_capacity,
    openHour: row.open_hour,
    closeHour: row.close_hour,
  };
}

// Every bookable resource at this gym (podHq's admin "Pods" Calendar page
// configures these) — a gym with exactly one behaves exactly as before
// this feature existed; more than one means the booking grid shows a
// resource selector.
export async function getPodResourcesForGym(gym: string): Promise<PodResource[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pod_resources")
    .select(POD_RESOURCE_COLUMNS)
    .eq("gym", gym)
    .order("resource_key");

  if (error) throw new Error(error.message);

  return (data ?? []).map(toPodResource);
}

// Not gym-scoped, unlike getPodResourcesForGym above — needed for the
// cross-gym PAYG booking flow (2026-08-26), where a resource's own gym
// isn't known to be the caller's gym in advance. Callers that need an
// IDOR-proofing check (a resource must belong to a specific gym) do that
// comparison themselves against the returned row's gym, same principle
// as every other ownership check in this app.
export async function getPodResourceById(resourceId: number): Promise<PodResource | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pod_resources")
    .select(POD_RESOURCE_COLUMNS)
    .eq("id", resourceId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return toPodResource(data);
}

// The resources behind a member's own bookings, wherever they are — the
// home gym's list alone misses a cross-gym booking's door (and its slot
// length), so callers merge these in for any booking it doesn't cover.
export async function getPodResourcesByIds(resourceIds: number[]): Promise<PodResource[]> {
  if (resourceIds.length === 0) return [];
  const admin = createAdminClient();
  const { data, error } = await admin.from("pod_resources").select(POD_RESOURCE_COLUMNS).in("id", resourceIds);

  if (error) throw new Error(error.message);
  return (data ?? []).map(toPodResource);
}
