// Pod Coach trial offer (2026-12-13, Carl): 20% off the first month of a
// membership, automatic (no code), for 7 days after the trial ends.
// Pure date logic here so it can be tested and used by the messages cron;
// trial-offer.ts adds the "never had a membership" check.
export const TRIAL_OFFER_PERCENT = 20;
export const TRIAL_OFFER_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface TrialDates {
  trial_started_at: string | null;
  trial_expires_at: string | null;
}

// When the offer ends, or null if this member's trial isn't in its offer
// window right now (never started, still running, or ended over 7 days ago).
export function trialOfferEndsAt(member: TrialDates, now: Date = new Date()): Date | null {
  if (!member.trial_started_at || !member.trial_expires_at) return null;
  const expires = new Date(member.trial_expires_at).getTime();
  const ends = expires + TRIAL_OFFER_DAYS * MS_PER_DAY;
  if (now.getTime() < expires || now.getTime() >= ends) return null;
  return new Date(ends);
}
