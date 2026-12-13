// Which Pod Coach trial message is due for a member right now (2026-12-13).
// Pure, so it can be tested. Each message has a window, not a single
// moment, so a once-a-day cron can't miss one, and a member who signed up
// long ago never gets a stale message when this first ships. The sender
// (trial-messages.ts) skips any message already in notification_log.
export type TrialMessageKind = "trial_setup_nudge" | "trial_welcome" | "trial_day4" | "trial_two_days_left" | "trial_ended";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export interface TrialStamps {
  trial_activated_at: string | null;
  trial_started_at: string | null;
  trial_expires_at: string | null;
}

export function dueTrialMessage(member: TrialStamps, now: Date = new Date()): TrialMessageKind | null {
  const t = now.getTime();

  if (!member.trial_started_at || !member.trial_expires_at) {
    // Tapped Start but never finished setup: one nudge after a day.
    if (!member.trial_activated_at) return null;
    const sinceActivated = t - new Date(member.trial_activated_at).getTime();
    return sinceActivated >= DAY && sinceActivated < 7 * DAY ? "trial_setup_nudge" : null;
  }

  const sinceStart = t - new Date(member.trial_started_at).getTime();
  const untilExpiry = new Date(member.trial_expires_at).getTime() - t;

  if (untilExpiry <= 0) return -untilExpiry < 2 * DAY ? "trial_ended" : null;
  if (untilExpiry <= 2 * DAY) return "trial_two_days_left";
  if (sinceStart >= 4 * DAY && sinceStart < 6 * DAY) return "trial_day4";
  // Normally sent the moment the trial starts; this catches a failed send.
  if (sinceStart < DAY) return "trial_welcome";
  return null;
}
