// Full franchise gym list — must match podHq's GYM_NAMES exactly (used
// verbatim in Revenue/users_gyms/gym_outgoings and everywhere else across
// both apps' shared Supabase project). Signup now asks a new member which
// gym they belong to (2026-08-16), replacing the old single hardcoded
// PILOT_GYM constant this app used while it was "Aylesbury Berryfields
// only" — a gym other than Aylesbury having no pod/Kisi config yet doesn't
// block a member signing up correctly tagged to it, it just means that
// gym's booking/unlock features aren't live for them yet.
export const GYM_NAMES = [
  "Aylesbury Berryfields",
  "Basingstoke",
  "Berkhamsted",
  "Crewe",
  "Croydon",
  "Fairford Leys",
  "Hackney",
  "Hove",
  "Kingston upon Thames",
  "Milton Keynes",
  "Oxford East",
] as const;

export type GymName = (typeof GYM_NAMES)[number];

// Gyms members can sign up to before opening day (2026-12-05: Croydon,
// so socials can point at the app with no launch date set yet).
// Members can join, browse and buy (pre-sales) but not book or
// waitlist. Purchases only go through once the gym's own Stripe is
// connected, so pre-sale money never lands on the platform account
// (see paymentsBlockedForGym in src/lib/data/stripe-config.ts). On
// opening day, remove the gym from this list and push.
export const OPENING_SOON_GYMS: readonly GymName[] = ["Croydon"];

export function isOpeningSoon(gym: string): boolean {
  return (OPENING_SOON_GYMS as readonly string[]).includes(gym);
}

// Gyms with no GymFlow feed: every sale goes through the app, so the
// Stripe webhook writes them to Revenue. NEVER add a gym whose sales
// GymFlow also reports, or they'd be counted twice. Must match
// APP_ONLY_GYMS in podHq's src/lib/data/types.ts. (Hove isn't listed: its
// own Stripe key already marks it as app-fed.)
export const APP_ONLY_GYMS: readonly GymName[] = ["Croydon"];

export function isAppOnlyGym(gym: string): boolean {
  return (APP_ONLY_GYMS as readonly string[]).includes(gym);
}

// Booking/waitlist gate: an opening-soon gym is closed to bookings
// unless staff gave this member early access in podHq (0113). Only
// booking uses this; purchases keep their own Stripe check.
export function isBookingBlockedForMember(gym: string, member: { early_access: boolean }): boolean {
  return isOpeningSoon(gym) && !member.early_access;
}

// Pod Coach trial gate (Carl, 2026-12-14): same rule as booking. The trial
// is a one-off, so a member at a gym that hasn't opened isn't offered it
// until they can train there; early-access members can start it.
export function isTrialBlockedForMember(gym: string, member: { early_access: boolean }): boolean {
  return isBookingBlockedForMember(gym, member);
}
