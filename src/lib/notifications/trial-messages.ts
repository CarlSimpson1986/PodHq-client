import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyFireAndForget, appUrl } from "@/lib/notifications/core";
import { resolveMemberContact } from "@/lib/notifications/resolve-member-contact";
import { sendPush } from "@/lib/push/send";
import { getTrialOffer } from "@/lib/coach/trial-offer";
import { isOpeningSoon } from "@/lib/gym";
import type { TrialMessageKind } from "@/lib/notifications/trial-schedule";
import {
  trialInviteEmail,
  trialInviteReminderEmail,
  trialSetupNudgeEmail,
  trialWelcomeEmail,
  trialDay4Email,
  trialTwoDaysLeftEmail,
  trialEndedEmail,
} from "@/lib/notifications/templates";

interface TrialMember {
  id: number;
  trial_started_at: string | null;
  trial_expires_at: string | null;
  marketing_consent_at: string | null;
}

// Sends one Pod Coach trial message by email and push, at most once per
// member (notification_log is the record). Reads the member's name, email
// and trial dates; sends only to Resend and the push services already in
// use. Never throws: a message must never break the caller.
export async function sendTrialMessage(member: TrialMember, kind: TrialMessageKind): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { count, error } = await admin
      .from("notification_log")
      .select("id", { count: "exact", head: true })
      .eq("member_id", member.id)
      .eq("event_type", kind);
    if (error) throw new Error(error.message);
    if ((count ?? 0) > 0) return false;

    const contact = await resolveMemberContact(member.id);
    if (!contact) return false;
    // Invites go only to an address the member has proved is theirs, and
    // not at a gym that hasn't opened (Carl, 2026-12-14): the 10 days
    // would run out before they could train there.
    if ((kind === "trial_invite" || kind === "trial_invite_reminder") && (!contact.emailConfirmed || isOpeningSoon(contact.gym))) {
      return false;
    }

    const base = appUrl();
    const trialEndsAt = member.trial_expires_at ?? new Date().toISOString();
    let email: { subject: string; html: string };
    let push: { title: string; body: string; url: string };

    switch (kind) {
      case "trial_invite":
        email = trialInviteEmail({ memberName: contact.name, appUrl: base });
        push = { title: "Your free Pod Coach trial is waiting", body: "10 days of workouts planned around you. Tap to start.", url: "/" };
        break;
      case "trial_invite_reminder":
        email = trialInviteReminderEmail({ memberName: contact.name, appUrl: base });
        push = { title: "Still want your free Pod Coach trial?", body: "A few quick questions and your 10 days start.", url: "/" };
        break;
      case "trial_setup_nudge":
        email = trialSetupNudgeEmail({ memberName: contact.name, setupUrl: `${base}/coach-onboarding` });
        push = { title: "Your Pod Coach trial is waiting", body: "Finish setting up in about two minutes. Your 10 days start then.", url: "/coach-onboarding" };
        break;
      case "trial_welcome":
        email = trialWelcomeEmail({ memberName: contact.name, trialEndsAt, appUrl: base });
        push = { title: "Your Pod Coach trial has started", body: "Open today's workout before your next session.", url: "/" };
        break;
      case "trial_day4":
        email = trialDay4Email({ memberName: contact.name, appUrl: base });
        push = { title: "How's Pod Coach going?", body: "Try asking the coach a question, or change today's workout.", url: "/" };
        break;
      case "trial_two_days_left":
        email = trialTwoDaysLeftEmail({ memberName: contact.name, trialEndsAt, membershipsUrl: `${base}/buy-membership` });
        push = { title: "2 days left on your Pod Coach trial", body: "Pod Coach comes with every membership.", url: "/buy-membership" };
        break;
      case "trial_ended": {
        // The offer is marketing: only for members who ticked consent.
        const offer = member.marketing_consent_at ? await getTrialOffer(member) : null;
        email = trialEndedEmail({ memberName: contact.name, membershipsUrl: `${base}/buy-membership`, offer });
        push = offer
          ? { title: "Your Pod Coach trial has ended", body: `Get ${offer.percentOff}% off your first month of any membership this week.`, url: "/buy-membership" }
          : { title: "Your Pod Coach trial has ended", body: "Your history and progress are saved.", url: "/buy-membership" };
        break;
      }
    }

    await notifyFireAndForget({ eventType: kind, to: contact.email, subject: email.subject, html: email.html, memberId: member.id, gym: contact.gym });
    await sendPush({ memberId: member.id, ...push });
    return true;
  } catch (error) {
    console.error("[trial-messages] failed", { memberId: member.id, kind, error: (error as Error).message });
    return false;
  }
}
