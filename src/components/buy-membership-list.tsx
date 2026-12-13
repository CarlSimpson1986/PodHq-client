"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { MembershipTier } from "@/lib/membership-tiers";
import { membershipPriceFor } from "@/lib/pricing";

// Derived, not stored — same categorization podHq's Setup catalog table
// uses (src/components/setup/catalog-view.tsx). Combo tiers (secondary
// set) group separately regardless of their primary credit type.
const CATEGORY_ORDER = ["Gym", "Recovery Room", "Combination"] as const;
function categoryFor(tier: MembershipTier): (typeof CATEGORY_ORDER)[number] {
  if (tier.creditTypeSecondary) return "Combination";
  if (tier.creditType === "recovery") return "Recovery Room";
  return "Gym";
}

export function BuyMembershipList({
  tiers,
  currentTierId,
  foundingMember = false,
  guest = false,
  trialOffer = null,
}: {
  tiers: MembershipTier[];
  // Shows the tier's founding price where one is set (src/lib/pricing.ts).
  foundingMember?: boolean;
  currentTierId: string | null;
  // Signed-out browsing (Apple guideline 5.1.1(v)) — prices only, with a
  // sign-in link in place of Subscribe; no promo code or booking link.
  guest?: boolean;
  // Pod Coach trial offer (trial-offer.ts): applied automatically at
  // checkout unless a promo code is entered.
  trialOffer?: { percentOff: number; endsAt: string } | null;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState("");

  const categories = useMemo(() => CATEGORY_ORDER.filter((cat) => tiers.some((t) => categoryFor(t) === cat)), [tiers]);
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORY_ORDER)[number] | null>(categories[0] ?? null);
  const visibleTiers = selectedCategory ? tiers.filter((t) => categoryFor(t) === selectedCategory) : tiers;

  async function buy(tierId: string) {
    if (pendingId) return;
    setError(null);
    setPendingId(tierId);
    try {
      const res = await fetch("/api/checkout-membership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tierId, ...(promoCode.trim() ? { promoCode: promoCode.trim() } : {}) }),
      });
      const body = await res.json();
      if (body.status !== "ok" || !body.url) {
        setError(body.message ?? "Could not start checkout.");
        setPendingId(null);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setError("Something went wrong. Try again.");
      setPendingId(null);
    }
  }

  const offerActive = trialOffer && !promoCode.trim();

  return (
    <div className="space-y-3">
      {trialOffer && (
        <div className="rounded-xl border border-card-light-foreground p-4">
          <p className="text-base font-semibold">{trialOffer.percentOff}% off your first month</p>
          <p className="mt-1 text-sm text-card-light-muted">
            Your Pod Coach trial offer, taken off automatically at checkout. Ends{" "}
            {new Date(trialOffer.endsAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" })}.
            Later months are full price. A promo code replaces this offer.
          </p>
        </div>
      )}
      {!guest && (
        <div>
          <label className="mb-1 block text-xs font-medium text-card-light-muted">Have a promo code?</label>
          <input
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value)}
            placeholder="Enter code"
            className="w-full rounded-lg border border-card-light-border px-3 py-2 text-sm uppercase text-card-light-foreground placeholder:normal-case placeholder:text-card-light-muted"
          />
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {currentTierId && (
        <p className="text-sm text-card-light-muted">
          Switching plans cancels your current plan immediately (no partial refund for the unused period) and starts
          the new one.
        </p>
      )}
      {categories.length > 1 && (
        <div className="flex gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={
                selectedCategory === cat
                  ? "rounded-lg bg-card-light-foreground px-3 py-1.5 text-sm font-semibold text-white"
                  : "rounded-lg border border-card-light-border px-3 py-1.5 text-sm text-card-light-muted hover:text-card-light-foreground"
              }
            >
              {cat}
            </button>
          ))}
        </div>
      )}
      {visibleTiers.map((tier) => {
        const isCurrent = tier.id === currentTierId;
        return (
          <div key={tier.id} className="flex items-center justify-between rounded-xl border border-card-light-border p-5">
            <div>
              <p className="text-base font-semibold">{tier.name}</p>
              {(() => {
                const price = membershipPriceFor(tier, { foundingMember });
                return (
                  <p className="mt-1 flex items-baseline gap-2 text-xl font-semibold tabular-nums text-card-light-foreground">
                    {price < tier.priceGBP && <span className="text-sm font-normal text-card-light-muted line-through">£{tier.priceGBP.toFixed(2)}</span>}
                    <span>
                      £{price.toFixed(2)}
                      <span className="text-sm font-normal text-card-light-muted"> / month</span>
                    </span>
                  </p>
                );
              })()}
              {offerActive && (
                <p className="text-sm font-medium text-card-light-foreground">
                  First month £{(membershipPriceFor(tier, { foundingMember }) * (1 - trialOffer.percentOff / 100)).toFixed(2)}
                </p>
              )}
              <p className="text-sm text-card-light-muted">{tier.label}</p>
            </div>
            {guest ? (
              <Link
                href="/login"
                className="shrink-0 rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Sign in to buy
              </Link>
            ) : isCurrent ? (
              <span className="rounded-lg border border-card-light-border px-4 py-2 text-sm font-semibold text-card-light-muted">
                Current plan
              </span>
            ) : (
              <button
                onClick={() => buy(tier.id)}
                disabled={!!pendingId}
                className="rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {pendingId === tier.id ? "Redirecting..." : currentTierId ? "Switch to this plan" : "Subscribe"}
              </button>
            )}
          </div>
        );
      })}
      {!guest && (
        <Link href="/book" className="mt-2 inline-block text-sm text-card-light-muted hover:text-card-light-foreground">
          Back to booking
        </Link>
      )}
    </div>
  );
}
