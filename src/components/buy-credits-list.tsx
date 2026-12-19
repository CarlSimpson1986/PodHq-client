"use client";

import { useState } from "react";
import Link from "next/link";
import type { CreditPackage } from "@/lib/credit-packages";
import { packPriceFor } from "@/lib/pricing";

type PackageWithClaimStatus = CreditPackage & { alreadyClaimed: boolean };

export function BuyCreditsList({
  packages,
  isSubscriber,
  foundingMember = false,
  gym,
  guest = false,
}: {
  foundingMember?: boolean;
  packages: PackageWithClaimStatus[];
  // Whether *this member* is eligible in principle (active membership,
  // not a founding member) — whether a given pack actually gets the
  // discount also depends on that pack's own networkEligible flag (a PT
  // pack doesn't, see podHq's 0065_catalog_network_eligible.sql), checked
  // per-item below rather than as one page-wide toggle.
  isSubscriber: boolean;
  // Only set when buying for a gym other than home (see buy-credits/
  // page.tsx) — omitted from the request otherwise, letting the API
  // route's own member.gym default apply exactly as before this change.
  gym?: string;
  // Signed-out browsing (Apple guideline 5.1.1(v)) — prices only, with a
  // sign-in link in place of Buy; no promo code or booking link.
  guest?: boolean;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState("");

  async function buy(packageId: string) {
    if (pendingId) return;
    setError(null);
    setPendingId(packageId);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId,
          ...(promoCode.trim() ? { promoCode: promoCode.trim() } : {}),
          ...(gym ? { gym } : {}),
        }),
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

  return (
    <div className="space-y-3">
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
      {isSubscriber && packages.some((pkg) => pkg.networkEligible) && (
        <p className="rounded-lg bg-accent/10 px-3 py-2 text-xs text-card-light-foreground">
          As a member, gym-session credit you buy now is 10% off and works at <strong>any gym</strong> — not just your
          own — unlike your monthly membership credits, which stay at your home gym.{" "}
          {packages.some((pkg) => pkg.trainerOnly) ? "PT and Recovery Room" : "Recovery Room"} packs aren&apos;t included.
        </p>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {packages.map((pkg) => {
        // Same rule as /api/checkout (src/lib/pricing.ts), so the price
        // shown is the price charged, founding members included.
        const price = packPriceFor(pkg, { foundingMember, hasMembership: isSubscriber });
        const discounted = price < pkg.priceGBP;
        return (
          <div key={pkg.id} className="flex items-center justify-between rounded-xl border border-card-light-border p-5">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-base font-semibold">{pkg.name}</p>
                {pkg.oneTimePerMember && (
                  <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">One-time offer</span>
                )}
              </div>
              {discounted ? (
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="text-sm text-card-light-muted line-through">£{pkg.priceGBP.toFixed(2)}</span>
                  <span className="text-xl font-semibold tabular-nums text-card-light-foreground">
                    £{price.toFixed(2)}
                  </span>
                </p>
              ) : (
                <p className="mt-1 text-xl font-semibold tabular-nums text-card-light-foreground">
                  £{pkg.priceGBP.toFixed(2)}
                </p>
              )}
              <p className="text-sm text-card-light-muted">{pkg.label}</p>
              {pkg.alreadyClaimed && <p className="mt-1 text-sm text-card-light-muted">Already claimed — limited to one per member.</p>}
            </div>
            {guest ? (
              <Link
                href="/login"
                className="shrink-0 rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Sign in to buy
              </Link>
            ) : (
            <button
              onClick={() => buy(pkg.id)}
              disabled={!!pendingId || pkg.alreadyClaimed}
              className="rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {pkg.alreadyClaimed ? "Claimed" : pendingId === pkg.id ? "Redirecting..." : "Buy"}
            </button>
            )}
          </div>
        );
      })}
      {!guest && (
        <Link
          href={gym ? `/book?gym=${encodeURIComponent(gym)}` : "/book"}
          className="mt-2 inline-block text-sm text-card-light-muted hover:text-card-light-foreground"
        >
          Back to booking
        </Link>
      )}
    </div>
  );
}
