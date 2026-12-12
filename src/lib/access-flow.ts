// Routing for the 3-step Access flow (/access, /access/address,
// /access/waiver). Carl, 2026-12-12: the flow "went round in circles" —
// it always restarted at step 1, finished on Profile instead of where the
// member came from, and Home/Bookings could still show "Complete Access"
// from the 30s client cache (next.config.ts staleTimes) after finishing.

export interface AccessFields {
  mobile_number: string | null;
  gender: string | null;
  address_line1: string | null;
  address_city: string | null;
  address_postcode: string | null;
  waiver_signed_at: string | null;
}

export type AccessStep = "contact" | "address" | "waiver";

const STEP_PATHS: Record<AccessStep, string> = {
  contact: "/access",
  address: "/access/address",
  waiver: "/access/waiver",
};

// First step still missing, or null once everything is done.
export function firstIncompleteStep(m: AccessFields): AccessStep | null {
  if (!m.mobile_number || !m.gender) return "contact";
  if (!m.address_line1 || !m.address_city || !m.address_postcode) return "address";
  if (!m.waiver_signed_at) return "waiver";
  return null;
}

// Only same-site paths ("/bookings"), never "//evil.com" or a full URL.
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

// Path to a step, carrying the member's return path along.
export function accessStepHref(step: AccessStep, next: string | null): string {
  const path = STEP_PATHS[step];
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

// Where to go once the waiver is signed.
export function accessDoneHref(next: string | null): string {
  return next ?? "/profile?access=complete";
}
