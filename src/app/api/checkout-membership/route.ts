import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, getActiveMembership } from "@/lib/data/member";
import { checkRateLimit } from "@/lib/rate-limit";
import { getGymStripeContext, paymentsBlockedForGym, PAYMENTS_NOT_OPEN_MESSAGE } from "@/lib/data/stripe-config";
import { getMembershipTierById } from "@/lib/data/catalog";
import { findApplicablePromoCode, redeemPromoCode, applyDiscount } from "@/lib/data/promo-codes";
import { checkoutMembershipSchema } from "@/lib/validation/checkout-membership";
import { membershipPriceFor } from "@/lib/pricing";
import { getTrialOffer, ensureTrialCoupon } from "@/lib/coach/trial-offer";

export async function POST(request: NextRequest) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(user.id, "/api/checkout-membership");
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  const parsed = checkoutMembershipSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return NextResponse.json({ status: "error", message: "No member profile found." }, { status: 403 });
  }

  // Opening-soon gym: pre-sales only through its own Stripe account.
  if (await paymentsBlockedForGym(member.gym)) {
    return NextResponse.json({ status: "error", message: PAYMENTS_NOT_OPEN_MESSAGE }, { status: 409 });
  }

  const tier = await getMembershipTierById(member.gym, parsed.data.tierId);
  if (!tier) {
    return NextResponse.json({ status: "error", message: "Unknown membership tier." }, { status: 400 });
  }

  // A gym with its own Stripe account — standalone or Connect — gets the
  // subscription created directly against that account. No config at all
  // falls back to the shared platform account.
  const { client: stripe, requestOptions: stripeOptions } = await getGymStripeContext(member.gym);

  // One active membership at a time. Same tier again is just a no-op
  // resubscribe attempt — block it. A genuinely different tier is a real
  // upgrade/downgrade: cancel the old subscription first, then let the
  // new Checkout Session below start the new one. Immediate cancellation,
  // not cancel_at_period_end — same behaviour as Profile's own Cancel
  // button, no proration/credit for the unused portion of the old tier's
  // period. The memberships row itself isn't updated here; the existing
  // customer.subscription.deleted webhook handler does that once Stripe
  // confirms the cancellation, same as every other Stripe-driven state
  // change in this app.
  const existing = await getActiveMembership(member.id);
  if (existing) {
    if (existing.tier_id === tier.id) {
      return NextResponse.json({ status: "error", message: "You're already on this plan." }, { status: 409 });
    }
    try {
      await stripe.subscriptions.cancel(existing.stripe_subscription_id, {}, stripeOptions);
    } catch (err) {
      console.error("[checkout-membership] failed to cancel existing subscription for switch", {
        error: err instanceof Error ? err.message : String(err),
      });
      return NextResponse.json(
        { status: "error", message: "Could not switch plans. Try again." },
        { status: 500 }
      );
    }
  }

  // Claimed atomically now (before payment) via redeem_promo_code() — see
  // podHq's 0044_promo_codes.sql. Applied to the recurring price directly
  // (every renewal, not just the first payment) — simplest behaviour,
  // matching how the Founding Member PAYG discount already works; revisit
  // if a first-payment-only promo is ever actually needed.
  // Founding price applies only where the gym set one on this tier (0111);
  // a promo code below is applied to the full price instead and wins.
  let priceGBP = membershipPriceFor(tier, { foundingMember: member.founding_member });
  if (parsed.data.promoCode) {
    const promoCode = await findApplicablePromoCode(member.gym, parsed.data.promoCode, tier.catalogItemId);
    if (!promoCode) {
      return NextResponse.json({ status: "error", message: "That promo code isn't valid for this item." }, { status: 400 });
    }
    const claimed = await redeemPromoCode(promoCode.id, member.id, tier.catalogItemId);
    if (!claimed) {
      return NextResponse.json({ status: "error", message: "That promo code has already been used or is no longer available." }, { status: 409 });
    }
    priceGBP = applyDiscount(tier.priceGBP, promoCode);
  }

  // Pod Coach trial offer (2026-12-13): 20% off the first payment only,
  // automatic within 7 days of the trial ending, for a member who has
  // never had a membership. A promo code replaces it rather than stacking.
  let trialCouponId: string | null = null;
  if (!parsed.data.promoCode && (await getTrialOffer(member))) {
    trialCouponId = await ensureTrialCoupon(stripe, stripeOptions);
  }

  const origin = request.nextUrl.origin;
  const checkoutSession = await stripe.checkout.sessions.create(
    {
      mode: "subscription",
      payment_method_types: ["card"],
      ...(trialCouponId ? { discounts: [{ coupon: trialCouponId }] } : {}),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "gbp",
            unit_amount: Math.round(priceGBP * 100),
            recurring: { interval: "month" },
            product_data: { name: `${tier.name} — ${tier.label}` },
          },
        },
      ],
      // Read back by the webhook (via the subscription object, not this
      // session's own metadata — invoice.payment_succeeded doesn't carry the
      // Checkout Session's metadata directly) to know who to credit, by how
      // much, and which tier they're on.
      subscription_data: {
        metadata: {
          member_id: String(member.id),
          tier_id: tier.id,
          tier_name: tier.name,
          credits_per_period: String(tier.creditsPerPeriod),
          credit_type: tier.creditType,
          // Combo tiers only — read back by the webhook on every renewal,
          // since credit_type is never stored on the memberships row
          // itself. See podHq's 0042_catalog_items_combo_credits.sql.
          ...(tier.creditsPerPeriodSecondary && tier.creditTypeSecondary
            ? { credits_per_period_secondary: String(tier.creditsPerPeriodSecondary), credit_type_secondary: tier.creditTypeSecondary }
            : {}),
        },
      },
      success_url: `${origin}/book?membership=success`,
      // Gym named for the same reason as /api/checkout (2026-12-17).
      cancel_url: `${origin}/buy-membership?membership=cancelled&gym=${encodeURIComponent(member.gym)}`,
    },
    stripeOptions
  );

  if (!checkoutSession.url) {
    return NextResponse.json({ status: "error", message: "Could not start checkout." }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", url: checkoutSession.url });
}
