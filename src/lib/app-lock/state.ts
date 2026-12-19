// When the app lock asks again (2026-12-19). Pure, so it can be tested
// away from the phone; app-lock-gate.tsx holds the real thing.

/** httpOnly cookie, set by /api/app-lock. On for this phone only. */
export const APP_LOCK_COOKIE = "mfp-app-lock";

export const RELOCK_AFTER_MS = 5 * 60 * 1000;

export interface UnlockRecord {
  /** Unlocked at least once since the app was opened. */
  unlocked: boolean;
  /** When the member last left the app, if they haven't been back since. */
  leftAt: number | null;
}

/** Fresh open, or away for five minutes or more. */
export function shouldLock({ unlocked, leftAt }: UnlockRecord, now: number): boolean {
  if (!unlocked) return true;
  if (leftAt === null) return false;
  const away = now - leftAt;
  // Negative means the phone's clock was moved back while away.
  return away < 0 || away >= RELOCK_AFTER_MS;
}

/** The lock only covers signed-in pages; Supabase's session cookie is sb-<ref>-auth-token(.n). */
export function hasSessionCookie(cookieNames: string[]): boolean {
  return cookieNames.some((name) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
}
