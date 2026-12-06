import { appUrl } from "./core";

// Member-supplied names (signup `name`, no character restriction beyond
// length — src/lib/validation/auth.ts) are interpolated into these HTML
// email bodies. Found in the 2026-08-16 OWASP audit: unescaped, a name like
// `<a href=...>` renders as real markup in the recipient's inbox — most
// dangerously in staff-facing emails (staffNewSignupEmail etc.), a phishing/
// spoofing vector against gym owners/admins. Escape any interpolated value
// that ultimately comes from a member, not from this app's own fixed data
// (gym names, catalog tier names, generated codes don't need this).
function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function formatGBP(amount: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount);
}

function formatSlot(iso: string): string {
  if (!iso) return "your session";
  const d = new Date(iso);
  // Explicit Europe/London — this runs on Vercel's servers, which are
  // UTC, so without it every slot time came out an hour early during BST
  // (found live 2026-09-23 from a real Fairford Leys booking email).
  const day = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  return `${day} at ${time}`;
}

// Shared header/footer — plain inline styles only, email clients can't use
// the app's Tailwind tokens/CSS variables. Redesigned 2026-09-07 to
// actually carry the app's real brand identity (black chrome, gold accent
// — see podhq-client's CLAUDE.md "Dashboard is the canonical reference")
// instead of a generic black bar with no accent colour at all. The gold/
// near-black pairing below (#c9a24b / #0a0a0b) is copied exactly from
// globals.css's --accent/--accent-foreground tokens, not invented, so it's
// provably the same accessible contrast already validated for the real
// app's own buttons. Logo kept alongside the wordmark text, not instead of
// it — many clients block remote images by default, so the text still
// carries the brand identity even when the image never loads.
const BRAND_GOLD = "#c9a24b";
const BRAND_NEAR_BLACK = "#0a0a0b";

function emailShell(bodyHtml: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px; overflow: hidden; color: #18181b;">
      <div style="background: ${BRAND_NEAR_BLACK}; padding: 28px 24px; text-align: center; border-bottom: 3px solid ${BRAND_GOLD};">
        <img src="${appUrl()}/icons/icon-512.png" width="40" height="40" alt="" style="display: block; margin: 0 auto 10px; border-radius: 8px;" />
        <strong style="font-size: 18px; color: #ffffff; letter-spacing: 0.3px;">My Fit Pod</strong>
      </div>
      <div style="padding: 28px 24px; line-height: 1.6;">
        ${bodyHtml}
      </div>
      <div style="padding: 16px 24px; border-top: 1px solid #f0f0f0; color: #9a9ba3; font-size: 12px; text-align: center;">
        My Fit Pod &mdash; this is an automated message, please don't reply directly to this email.
      </div>
    </div>
  `;
}

/** Every CTA button uses this — matches the app's own bg-accent/text-accent-foreground button styling exactly (see e.g. dashboard's "Upgrade"/"Set up Pod Coach" buttons). */
function ctaButton(url: string, label: string): string {
  return `<p style="margin-top: 16px;"><a href="${url}" style="display: inline-block; background: ${BRAND_GOLD}; color: ${BRAND_NEAR_BLACK}; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">${label}</a></p>`;
}

interface EmailContent {
  subject: string;
  html: string;
}

export function bookingConfirmedEmail(input: {
  memberName: string;
  gym: string;
  slotStart: string;
  isFirstBooking: boolean;
  accessComplete: boolean;
}): EmailContent {
  const firstBookingGuide = input.isFirstBooking
    ? `
      <p style="margin-top: 16px;"><strong>This is your first session, so here's how it works:</strong></p>
      <ul style="padding-left: 20px; margin: 8px 0;">
        ${
          input.accessComplete
            ? ""
            : `<li style="margin-bottom: 8px;">Before you arrive, complete your Access details (mobile number, address, waiver) &mdash; go to <strong>Profile &rarr; Access</strong> in the app. The door won't unlock until this is done.</li>`
        }
        <li style="margin-bottom: 8px;">Make sure Location Services are turned on for the app &mdash; the door only unlocks when you're actually at the gym.</li>
        <li style="margin-bottom: 8px;">When you arrive, go to <strong>Bookings</strong> and tap <strong>Unlock</strong> to open the door.</li>
      </ul>
    `
    : "";
  return {
    subject: "Booking confirmed",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>Your pod session at <strong>${input.gym}</strong> is confirmed for <strong>${formatSlot(input.slotStart)}</strong>.</p>
      ${firstBookingGuide}
      <p>See you there!</p>
    `),
  };
}

export function bookingCancelledEmail(input: {
  memberName: string;
  gym: string;
  slotStart: string;
  refunded: boolean;
}): EmailContent {
  const refundLine = input.refunded
    ? "Your credit has been refunded."
    : "This was within 3 hours of your session, so the credit was not refunded.";
  return {
    subject: "Booking cancelled",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>Your session at <strong>${input.gym}</strong> on <strong>${formatSlot(input.slotStart)}</strong> has been cancelled.</p>
      <p>${refundLine}</p>
    `),
  };
}

export function creditPackPurchasedEmail(input: { memberName: string; credits: number }): EmailContent {
  return {
    subject: "Credit pack purchased",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>Thanks for your purchase &mdash; <strong>${input.credits} credit${input.credits === 1 ? "" : "s"}</strong> have been added to your account.</p>
    `),
  };
}

export function giftVoucherPurchasedEmail(input: {
  memberName: string;
  code: string;
  amountGBP: number;
  credits: number;
}): EmailContent {
  return {
    subject: "Gift voucher purchased",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>Your ${formatGBP(input.amountGBP)} gift voucher is ready &mdash; worth <strong>${input.credits} credit${input.credits === 1 ? "" : "s"}</strong>.</p>
      <p>Code: <strong>${input.code}</strong></p>
    `),
  };
}

export function membershipStartedEmail(input: {
  memberName: string;
  tierName: string;
  creditsPerPeriod: number;
}): EmailContent {
  return {
    subject: "Membership started",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>Your <strong>${input.tierName}</strong> membership is active &mdash; ${input.creditsPerPeriod} credit${input.creditsPerPeriod === 1 ? "" : "s"} have been added.</p>
    `),
  };
}

export function membershipRenewedEmail(input: {
  memberName: string;
  tierName: string;
  creditsPerPeriod: number;
}): EmailContent {
  return {
    subject: "Membership renewed",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>Your <strong>${input.tierName}</strong> membership has renewed &mdash; ${input.creditsPerPeriod} credit${input.creditsPerPeriod === 1 ? "" : "s"} have been added.</p>
    `),
  };
}

export function staffNewSignupEmail(input: { memberName: string; gym: string }): EmailContent {
  return {
    subject: `New signup: ${input.memberName}`,
    html: emailShell(`
      <p><strong>${escapeHtml(input.memberName)}</strong> just signed up at <strong>${input.gym}</strong>.</p>
    `),
  };
}

// The door system itself (PDK/Kisi) failed a member who passed every one
// of this app's own checks — they may be stood outside a locked door.
// Carl, 2026-09-23: the gym's owner/staff should hear about it so they
// can let the member in or chase the fault. Mobile included so staff can
// ring them straight away; detail is the door system's own error, for
// diagnosing the fault.
export function staffUnlockFailedEmail(input: {
  memberName: string;
  mobile: string | null;
  gym: string;
  doorLabel: string;
  slotStart: string;
  detail: string;
}): EmailContent {
  return {
    subject: `Door didn't open for ${input.memberName} at ${input.gym}`,
    html: emailShell(`
      <p><strong>${escapeHtml(input.memberName)}</strong> tried to unlock <strong>${escapeHtml(input.doorLabel)}</strong> at <strong>${input.gym}</strong> for their ${formatSlot(input.slotStart)} booking, but the door system didn't open it.</p>
      <p>They may be waiting outside.${input.mobile ? ` Their mobile: <strong>${escapeHtml(input.mobile)}</strong>.` : ""}</p>
      <p style="color: #71717a; font-size: 13px;">Door system response: ${escapeHtml(input.detail)}</p>
    `),
  };
}

// Manual handling by design (2026-09-09, Play Store account-deletion
// requirement) -- not self-service, so a real person confirms what's being
// removed (Stripe subscription status, booking history, etc.) before
// anything is deleted. memberName/gym are null when the submitted email
// doesn't match any member row (e.g. a typo, or someone who never actually
// signed up) -- still forwarded rather than silently dropped, since it's
// a real submitted request either way.
export function staffAccountDeletionRequestEmail(input: { email: string; memberName: string | null; gym: string | null }): EmailContent {
  return {
    subject: `Account deletion request: ${input.email}`,
    html: emailShell(`
      <p><strong>${escapeHtml(input.email)}</strong> has requested their account and data be deleted.</p>
      ${
        input.memberName
          ? `<p>Matched member: <strong>${escapeHtml(input.memberName)}</strong> at <strong>${input.gym}</strong>.</p>`
          : `<p>No matching member account was found for this email — may be a typo, or an account that was never completed.</p>`
      }
    `),
  };
}

export function unansweredChatQuestionEmail(input: { memberName: string; gym: string; question: string }): EmailContent {
  return {
    subject: `POD chat couldn't answer: ${input.memberName}`,
    html: emailShell(`
      <p><strong>${escapeHtml(input.memberName)}</strong> at <strong>${input.gym}</strong> asked the help chat something it couldn't answer:</p>
      <p style="margin: 16px 0; padding: 12px 16px; background: #f5f5f5; border-radius: 8px; font-style: italic;">&ldquo;${escapeHtml(input.question)}&rdquo;</p>
      <p>Worth a reply directly, and a review of podHq's Chat Questions page so it's covered next time.</p>
    `),
  };
}

export function professionalInquiryEmail(input: { memberName: string; gym: string; professionalName: string; message: string }): EmailContent {
  return {
    subject: `PT inquiry: ${input.memberName} → ${input.professionalName}`,
    html: emailShell(`
      <p><strong>${escapeHtml(input.memberName)}</strong> at <strong>${input.gym}</strong> asked to be put in touch with <strong>${escapeHtml(input.professionalName)}</strong>:</p>
      <p style="margin: 16px 0; padding: 12px 16px; background: #f5f5f5; border-radius: 8px; font-style: italic;">&ldquo;${escapeHtml(input.message)}&rdquo;</p>
      <p>Reach out to arrange it — this is also logged on podHq's Professionals page.</p>
    `),
  };
}

export function staffMembershipCancelledEmail(input: {
  memberName: string;
  gym: string;
  tierName: string;
}): EmailContent {
  return {
    subject: `Membership cancelled: ${input.memberName}`,
    html: emailShell(`
      <p><strong>${escapeHtml(input.memberName)}</strong> at <strong>${input.gym}</strong> cancelled their <strong>${input.tierName}</strong> membership.</p>
    `),
  };
}

export function staffGiftVoucherPurchasedEmail(input: {
  purchaserName: string;
  gym: string;
  amountGBP: number;
}): EmailContent {
  return {
    subject: `Gift voucher purchased: ${formatGBP(input.amountGBP)}`,
    html: emailShell(`
      <p><strong>${escapeHtml(input.purchaserName)}</strong> at <strong>${input.gym}</strong> purchased a ${formatGBP(input.amountGBP)} gift voucher.</p>
    `),
  };
}

export function waitlistOfferedEmail(input: {
  memberName: string;
  gym: string;
  slotStart: string;
  acceptUrl: string;
}): EmailContent {
  return {
    subject: "A spot just opened up!",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>A spot for <strong>${formatSlot(input.slotStart)}</strong> at <strong>${input.gym}</strong> just opened up, and you're next on the waitlist.</p>
      <p><strong>You have 15 minutes to claim it</strong> before it's offered to the next person.</p>
      ${ctaButton(input.acceptUrl, "Claim this spot")}
    `),
  };
}

export function creditsLowEmail(input: { memberName: string; creditsRemaining: number; buyCreditsUrl: string }): EmailContent {
  return {
    subject: input.creditsRemaining === 1 ? "You're down to your last credit" : `Only ${input.creditsRemaining} credits left`,
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>You've got <strong>${input.creditsRemaining} credit${input.creditsRemaining === 1 ? "" : "s"}</strong> left on your account.</p>
      <p>Top up now so you don't miss your next session.</p>
      ${ctaButton(input.buyCreditsUrl, "Buy more credits")}
    `),
  };
}

export function winBackEmail(input: { memberName: string; gym: string; daysSinceLastVisit: number; bookUrl: string }): EmailContent {
  return {
    subject: "We haven't seen you in a while",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>It's been ${input.daysSinceLastVisit} days since your last session at <strong>${input.gym}</strong> &mdash; your pod's still waiting for you.</p>
      ${ctaButton(input.bookUrl, "Book your next session")}
    `),
  };
}

// Complementary to winBackEmail, not a replacement — this one's
// personalised to the member's own normal pace (see
// training-nudge/route.ts), so it fires much sooner for a high-frequency
// member than win-back's flat 21-day threshold ever would.
export function trainingNudgeEmail(input: { memberName: string; gym: string; daysSinceLastSession: number; bookUrl: string }): EmailContent {
  return {
    subject: "Time to get back in the pod?",
    html: emailShell(`
      <p>Hi ${escapeHtml(input.memberName)},</p>
      <p>It's been ${input.daysSinceLastSession} days since your last session at <strong>${input.gym}</strong> &mdash; a bit longer than your usual pace.</p>
      ${ctaButton(input.bookUrl, "Book your next session")}
    `),
  };
}

// Sent once a member confirms their email at a gym that hasn't opened yet
// (OPENING_SOON_GYMS). Croydon, 2026-12-06: no Brevo nurture list yet, so
// this is the only thing a new signup hears back. Deliberately makes no
// promise of a date, price or offer: none are fixed yet. Goes to every
// confirmed signup at that gym, consent or not (Carl's call), so it stays
// a plain account message with no marketing in it.
export function openingSoonWelcomeEmail(input: { memberName: string; gym: string; appUrl: string }): EmailContent {
  const firstName = input.memberName.trim().split(/\s+/)[0] || "there";
  return {
    subject: `You're signed up to My Fit Pod ${input.gym}`,
    html: emailShell(`
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>Thanks for signing up to <strong>My Fit Pod ${input.gym}</strong>. We're not open just yet, but your account is ready and waiting.</p>
      <p>We'll email you as soon as booking opens, so you can grab your first session.</p>
      <p>To get ahead, open the app and fill in your Access details (<strong>Profile &rarr; Access</strong>), so the door's ready for you on day one.</p>
      ${ctaButton(input.appUrl, "Open the app")}
    `),
  };
}
