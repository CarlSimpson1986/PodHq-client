import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, getActiveMembership } from "@/lib/data/member";
import { checkRateLimit } from "@/lib/rate-limit";
import { getGymStripeContext, paymentsBlockedForGym, PAYMENTS_NOT_OPEN_MESSAGE } from "@/lib/data/stripe-config";
import { getCreditPackageById, hasMemberClaimedItem } from "@/lib/data/catalog";
import { canBuyPackage } from "@/lib/credit-packages";
import { findApplicablePromoCode, redeemPromoCode, applyDiscount } from "@/lib/data/promo-codes";
import { checkoutSchema } from "@/lib/validation/checkout";
import { GYM_NAMES } from "@/lib/gym";
import { packPriceFor } from "@/lib/pricing";

function isGymName(value: string): value is (typeof GYM_NAMES)[number] {
  return (GYM_NAMES as readonly string[]).includes(value);
}

export async function POST(request: NextRequest) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(user.id, "/api/checkout");
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return NextResponse.json({ status: "error", message: "No member profile found." }, { status: 403 });
  }

  // Which gym's catalog/Stripe account this purchase actually goes
  // through — the gym the member was browsing (?gym= on /buy-credits,
  // carried from /book's "Buy more" link), not always their home gym.
  // Falls back to home gym if absent or not a real gym name, so a plain
  // link to /buy-credits with no param behaves exactly as before this
  // change.
  const gym = parsed.data.gym && isGymName(parsed.data.gym) ? parsed.data.gym : member.gym;

  // Before anything is claimed (promo codes are redeemed below): an
  // opening-soon gym takes pre-sales only via its own Stripe account.
  if (await paymentsBlockedForGym(gym)) {
    return NextResponse.json({ status: "error", message: PAYMENTS_NOT_OPEN_MESSAGE }, { status: 409 });
  }

  const pkg = await getCreditPackageById(gym, parsed.data.packageId);
  if (!pkg) {
    return NextResponse.json({ status: "error", message: "Unknown credit package." }, { status: 400 });
  }

  if (!canBuyPackage(pkg, member.is_trainer)) {
    return NextResponse.json({ status: "error", message: "This pack is for personal trainers only." }, { status: 403 });
  }

  // Self-service only — staff can still sell/grant this again via podHq
  // regardless (staff discretion, not enforced there).
  if (pkg.oneTimePerMember && (await hasMemberClaimedItem(member.id, pkg.id))) {
    return NextResponse.json(
      { status: "error", message: "This is a one-time offer — you've already claimed it." },
      { status: 409 }
    );
  }

  // A promo code the member typed in takes priority over either automatic
  // discount below rather than stacking — an explicit code is a
  // deliberate choice, both automatic discounts are passive. Founding
  // Member (20% off, permanent) takes priority over the subscriber
  // top-up discount (10% off, 2026-08-26) rather than stacking the two —
  // simplest rule, and a founding member's discount is already the
  // bigger one. The subscriber discount only applies to a network-
  // eligible pack (pkg.networkEligible — plain gym-session credit, not a
  // PT pack or Recovery Room pack, see podHq's
  // 0065_catalog_network_eligible.sql) — it's an incentive specifically
  // for buying cross-gym-usable credit, not a blanket subscriber
  // discount on everything.
  // Claimed atomically now (before payment) via redeem_promo_code() — see
  // podHq's 0044_promo_codes.sql for the accepted abandoned-checkout tradeoff.
  let priceGBP = packPriceFor(pkg, {
    foundingMember: member.founding_member,
    hasMembership: !member.founding_member && pkg.networkEligible ? (await getActiveMembership(member.id)) !== null : false,
  });
  if (parsed.data.promoCode) {
    const promoCode = await findApplicablePromoCode(gym, parsed.data.promoCode, pkg.catalogItemId);
    if (!promoCode) {
      return NextResponse.json({ status: "error", message: "That promo code isn't valid for this item." }, { status: 400 });
    }
    const claimed = await redeemPromoCode(promoCode.id, member.id, pkg.catalogItemId);
    if (!claimed) {
      return NextResponse.json({ status: "error", message: "That promo code has already been used or is no longer available." }, { status: 409 });
    }
    priceGBP = applyDiscount(pkg.priceGBP, promoCode);
  }

  const origin = request.nextUrl.origin;
  // A gym with its own Stripe account — standalone (Carl's own gyms) or
  // Connect (a franchisee that's completed onboarding) — gets the
  // Checkout Session created directly against that account, so money and
  // Stripe's processing fee land there, not on the shared platform
  // account. No config at all falls back to the platform account exactly
  // as every gym behaved before per-gym Stripe existed. Uses the
  // resolved `gym` (not member.gym) — this is the actual point of the
  // 2026-08-19 fix: buying while browsing another gym pays that gym, not
  // always home.
  const { client: stripe, requestOptions: stripeOptions } = await getGymStripeContext(gym);
  // Carries the purchase-gym back through so a member who bought credit
  // to spend at another gym lands back on that gym's /book view, not
  // their own — they'd otherwise have to re-select it after paying.
  const bookRedirect = gym === member.gym ? "/book" : `/book?gym=${encodeURIComponent(gym)}`;
  const checkoutSession = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "gbp",
            unit_amount: Math.round(priceGBP * 100),
            product_data: { name: `${pkg.name} — ${pkg.label}` },
          },
        },
      ],
      // Read back by the webhook to know who to credit and by how much —
      // the webhook has no session/cookie context of its own (it's Stripe's
      // server calling us, not the member's browser).
      metadata: {
        member_id: String(member.id),
        credits: String(pkg.credits),
        packageId: pkg.id,
        creditType: pkg.creditType,
        networkEligible: String(pkg.networkEligible),
        // Combo packs only: the webhook grants this second credit too.
        ...(pkg.creditsSecondary && pkg.creditTypeSecondary
          ? { creditsSecondary: String(pkg.creditsSecondary), creditTypeSecondary: pkg.creditTypeSecondary }
          : {}),
      },
      success_url: `${origin}${bookRedirect}${bookRedirect.includes("?") ? "&" : "?"}purchase=success`,
      // Always name the gym (2026-12-17): on Android, Checkout opens in Chrome,
      // which has no session, so a gym-less return URL showed a signed-out
      // page on the first gym in the list (Aylesbury Berryfields).
      cancel_url: `${origin}/buy-credits?purchase=cancelled&gym=${encodeURIComponent(gym)}`,
    },
    stripeOptions
  );

  if (!checkoutSession.url) {
    return NextResponse.json({ status: "error", message: "Could not start checkout." }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", url: checkoutSession.url });
}
