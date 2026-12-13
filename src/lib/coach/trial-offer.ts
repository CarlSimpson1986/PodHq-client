import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Member } from "@/lib/data/member";
import { TRIAL_OFFER_PERCENT, trialOfferEndsAt } from "@/lib/coach/trial-offer-window";

export interface TrialOffer {
  percentOff: number;
  endsAt: string;
}

// The offer is for converting a trial, so only a member who has never had
// a membership (any status) qualifies.
export async function getTrialOffer(member: Pick<Member, "id" | "trial_started_at" | "trial_expires_at">, now: Date = new Date()): Promise<TrialOffer | null> {
  const endsAt = trialOfferEndsAt(member, now);
  if (!endsAt) return null;

  const admin = createAdminClient();
  const { count, error } = await admin.from("memberships").select("id", { count: "exact", head: true }).eq("member_id", member.id);
  if (error) throw new Error(error.message);
  if ((count ?? 0) > 0) return null;

  return { percentOff: TRIAL_OFFER_PERCENT, endsAt: endsAt.toISOString() };
}

// One coupon per Stripe account (each gym can have its own), created on
// first use. duration "once" = the first invoice only; renewals are full
// price.
const TRIAL_COUPON_ID = `pod-coach-trial-${TRIAL_OFFER_PERCENT}-first-month`;

export async function ensureTrialCoupon(stripe: Stripe, requestOptions: Stripe.RequestOptions | undefined): Promise<string> {
  try {
    return (await stripe.coupons.retrieve(TRIAL_COUPON_ID, {}, requestOptions)).id;
  } catch (error) {
    if ((error as { code?: string }).code !== "resource_missing") throw error;
  }
  const created = await stripe.coupons.create(
    { id: TRIAL_COUPON_ID, percent_off: TRIAL_OFFER_PERCENT, duration: "once", name: `${TRIAL_OFFER_PERCENT}% off your first month` },
    requestOptions
  );
  return created.id;
}
