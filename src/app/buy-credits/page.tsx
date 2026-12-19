import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, getActiveMembership } from "@/lib/data/member";
import { getCreditPackages, getClaimedOneTimeItemIds } from "@/lib/data/catalog";
import { canBuyPackage } from "@/lib/credit-packages";
import { isGymName } from "@/lib/guest-gym";
import { BuyCreditsList } from "@/components/buy-credits-list";
import { GuestGymPicker } from "@/components/guest-gym-picker";
import { PageHero } from "@/components/page-hero";
import { HomeIcon } from "@/components/icons";
import { NoMemberProfile } from "@/components/no-member-profile";
import { RedeemVoucherForm } from "@/components/redeem-voucher-form";
import { ShopBackLink } from "@/components/shop-back-link";
import { BottomNav } from "@/components/bottom-nav";
import { resolveGuestGym } from "@/lib/guest-gym-server";

// PT packs are hidden until staff mark someone as a PT (2026-12-19), so
// this is how a trainer finds out they exist. Same address as the terms.
function TrainerNote() {
  return (
    <p className="mt-4 text-sm text-card-light-muted">
      Are you a personal trainer? Email{" "}
      <a href="mailto:hello@myfitpod.co.uk" className="underline">
        hello@myfitpod.co.uk
      </a>{" "}
      to get set up.
    </p>
  );
}

export default async function BuyCreditsPage({ searchParams }: { searchParams: Promise<{ gym?: string }> }) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  // Signed-out visitors can browse a gym's credit packs (Apple guideline
  // 5.1.1(v)); buying still needs an account — the list swaps its Buy
  // buttons for a sign-in link, and /api/checkout stays behind proxy.ts's
  // auth gate regardless. No voucher redemption here: that's account-based.
  if (!user) {
    const params = await searchParams;
    const gym = await resolveGuestGym(params.gym);
    const creditPackages = gym ? (await getCreditPackages(gym)).filter((pkg) => canBuyPackage(pkg, false)) : [];
    return (
      <main className="flex min-h-full flex-1 flex-col">
        <PageHero title="Credit packs" subtitle="Top up to book pod sessions." />
        <div className="flex-1 space-y-3 px-6 pb-10 pt-4">
          <ShopBackLink />
          <div className="mx-auto w-full max-w-md card-light space-y-4 p-6">
            <GuestGymPicker gym={gym} />
            {gym === null ? (
              <p className="text-sm text-card-light-muted">Choose your gym to see its credit packs.</p>
            ) : creditPackages.length === 0 ? (
              <p className="text-sm text-card-light-muted">No credit packs are available at {gym} yet.</p>
            ) : (
              <BuyCreditsList
                packages={creditPackages.map((pkg) => ({ ...pkg, alreadyClaimed: false }))}
                isSubscriber={false}
                guest
              />
            )}
            {gym !== null && <TrainerNote />}
          </div>
        </div>
      </main>
    );
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return <NoMemberProfile />;
  }

  // Which gym this purchase prices/pays out to (2026-08-26) — carried
  // from /book's "Buy more" link so buying while browsing another gym
  // actually prices and pays that gym, not always home. Same trust
  // model as /book's own ?gym= — anyone can browse any gym's catalog,
  // there's no "ownership" concept for pricing the way there is for
  // booking a physical resource, so no membership/PAYG gating needed
  // here, just a valid-gym-name check.
  const params = await searchParams;
  const gym = params.gym && isGymName(params.gym) ? params.gym : member.gym;

  const [allPackages, claimedItemIds, membership] = await Promise.all([
    getCreditPackages(gym),
    getClaimedOneTimeItemIds(member.id),
    getActiveMembership(member.id),
  ]);

  const creditPackages = allPackages.filter((pkg) => canBuyPackage(pkg, member.is_trainer));

  // Subscriber top-up discount (2026-08-26): whether *this member* is
  // eligible in principle — a founding member's own 20% discount already
  // wins over this 10% one at checkout (/api/checkout), so it shouldn't
  // be previewed for them too. Founding Member pricing is previewed per
  // pack via src/lib/pricing.ts (2026-12-05). Per-item eligibility (pkg.networkEligible — excludes PT/Recovery
  // packs) is checked in BuyCreditsList itself, not here.
  const isSubscriber = !member.founding_member && membership !== null;

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <PageHero
        title={gym === member.gym ? "Buy credits" : `Buy credits — ${gym}`}
        subtitle={
          gym === member.gym
            ? "Top up to book more pod sessions."
            : `Priced and paid to ${gym} — you're buying this to spend there, not your home gym.`
        }
        icon={HomeIcon}
        iconHref="/"
      />
      <div className="flex-1 space-y-3 px-6 pb-10 pt-4">
        <ShopBackLink />
        <div className="mx-auto w-full max-w-md space-y-4">
          <div className="card-light p-6">
            <BuyCreditsList
              packages={creditPackages.map((pkg) => ({ ...pkg, alreadyClaimed: claimedItemIds.has(pkg.id) }))}
              isSubscriber={isSubscriber}
              foundingMember={member.founding_member}
              gym={gym === member.gym ? undefined : gym}
            />
            {!member.is_trainer && <TrainerNote />}
          </div>
          <div className="card-light p-6">
            <RedeemVoucherForm />
          </div>
        </div>
      </div>
      <BottomNav />
    </main>
  );
}
