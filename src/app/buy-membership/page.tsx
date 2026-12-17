import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, getActiveMembership } from "@/lib/data/member";
import { getMembershipTiers } from "@/lib/data/catalog";
import { BuyMembershipList } from "@/components/buy-membership-list";
import { GuestGymPicker } from "@/components/guest-gym-picker";
import { PageHero } from "@/components/page-hero";
import { ShopBackLink } from "@/components/shop-back-link";
import { BottomNav } from "@/components/bottom-nav";
import { resolveGuestGym } from "@/lib/guest-gym-server";
import { HomeIcon } from "@/components/icons";
import { NoMemberProfile } from "@/components/no-member-profile";
import { getTrialOffer } from "@/lib/coach/trial-offer";

export default async function BuyMembershipPage({ searchParams }: { searchParams: Promise<{ gym?: string }> }) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  // Signed-out visitors can browse a gym's memberships (Apple guideline
  // 5.1.1(v)); subscribing still needs an account — the list swaps its
  // Subscribe buttons for a sign-in link, and /api/checkout-membership
  // stays behind proxy.ts's auth gate regardless.
  if (!user) {
    const params = await searchParams;
    const gym = await resolveGuestGym(params.gym);
    const membershipTiers = gym ? await getMembershipTiers(gym) : [];
    return (
      <main className="flex min-h-full flex-1 flex-col">
        <PageHero title="Memberships" subtitle="A monthly credit allowance, billed automatically." />
        <div className="flex-1 space-y-3 px-6 pb-10 pt-4">
          <ShopBackLink />
          <div className="mx-auto w-full max-w-md card-light space-y-4 p-6">
            <GuestGymPicker gym={gym} />
            {gym === null ? (
              <p className="text-sm text-card-light-muted">Choose your gym to see its memberships.</p>
            ) : membershipTiers.length === 0 ? (
              <p className="text-sm text-card-light-muted">No memberships are available at {gym} yet.</p>
            ) : (
              <BuyMembershipList tiers={membershipTiers} currentTierId={null} guest />
            )}
          </div>
        </div>
      </main>
    );
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return <NoMemberProfile />;
  }

  const [activeMembership, membershipTiers, trialOffer] = await Promise.all([
    getActiveMembership(member.id),
    getMembershipTiers(member.gym),
    getTrialOffer(member),
  ]);

  return (
    <main className="flex min-h-full flex-1 flex-col pb-20">
      <PageHero title="Buy membership" subtitle="A monthly credit allowance, billed automatically." icon={HomeIcon} iconHref="/" />
      <div className="flex-1 space-y-3 px-6 pb-10 pt-4">
        <ShopBackLink />
        <div className="mx-auto w-full max-w-md card-light p-6">
          <BuyMembershipList tiers={membershipTiers} currentTierId={activeMembership?.tier_id ?? null} foundingMember={member.founding_member} trialOffer={trialOffer} />
        </div>
      </div>
      <BottomNav />
    </main>
  );
}
