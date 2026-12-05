// What a member pays before any promo code (a promo code is applied to
// the full price instead and wins outright; see the checkout routes).
// Pure, so the buy pages and checkout routes can't drift apart.
//
// Founding Members: an item's own founding price when it has one (set
// per item in podHq Setup, 0111). Without one, the original rule from
// Hove: 20% off credit packs, nothing off memberships.
// Subscribers (active membership, not a Founding Member): 10% off a
// network-eligible pack, unchanged.

export const LEGACY_FOUNDING_PACK_DISCOUNT = 0.8;
export const SUBSCRIBER_TOP_UP_DISCOUNT = 0.9;

export function roundPence(gbp: number): number {
  return Math.round(gbp * 100) / 100;
}

export function packPriceFor(
  pkg: { priceGBP: number; foundingPriceGBP: number | null; networkEligible: boolean },
  member: { foundingMember: boolean; hasMembership: boolean }
): number {
  if (member.foundingMember) {
    return roundPence(pkg.foundingPriceGBP ?? pkg.priceGBP * LEGACY_FOUNDING_PACK_DISCOUNT);
  }
  if (pkg.networkEligible && member.hasMembership) {
    return roundPence(pkg.priceGBP * SUBSCRIBER_TOP_UP_DISCOUNT);
  }
  return pkg.priceGBP;
}

export function membershipPriceFor(tier: { priceGBP: number; foundingPriceGBP: number | null }, member: { foundingMember: boolean }): number {
  if (member.foundingMember && tier.foundingPriceGBP !== null) return roundPence(tier.foundingPriceGBP);
  return tier.priceGBP;
}
