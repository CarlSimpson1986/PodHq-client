import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { PageHero } from "@/components/page-hero";
import { HomeIcon } from "@/components/icons";
import { NoMemberProfile } from "@/components/no-member-profile";
import { AccessContactForm } from "@/components/access-contact-form";
import { accessStepHref, firstIncompleteStep, safeNextPath } from "@/lib/access-flow";

export default async function AccessContactPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return <NoMemberProfile />;
  }

  // Jump straight to the first unfinished step instead of restarting at
  // step 1 every time. Once everything is done, this page stays open so
  // details can still be edited from Profile.
  const next = safeNextPath((await searchParams).next);
  const step = firstIncompleteStep(member);
  if (step && step !== "contact") {
    redirect(accessStepHref(step, next));
  }

  return (
    <main className="flex min-h-full flex-1 flex-col">
      <PageHero title="Access — Step 1 of 3" subtitle="A one-off before you can unlock the door: contact details, address, then the waiver." icon={HomeIcon} iconHref="/" />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md card-light p-6">
          <AccessContactForm next={next} initialMobileNumber={member.mobile_number ?? ""} initialGender={member.gender ?? ""} />
        </div>
      </div>
    </main>
  );
}
