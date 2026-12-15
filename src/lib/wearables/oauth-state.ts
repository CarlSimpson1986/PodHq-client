import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";

// Signed OAuth `state` for the Google Health (Fitbit) connection,
// 2026-12-15. In the Android app, Google's sign-in opens in Chrome, not
// the app's WebView, so when Google returns to the callback there's no
// app session cookie and no state cookie: every in-app connection was
// silently dropped. The state now carries which member started the flow,
// signed so it can't be forged, and expires after 10 minutes.
//
// Security: a valid state can only be minted by /connect for the signed-in
// member, so nobody can attach a Google account to someone else's member.
// Someone feeding a victim a callback link with their own code and state
// only ever links to their own member, which gains them nothing.

const STATE_TTL_MS = 10 * 60 * 1000;

function signingKey(): Buffer {
  const secret = process.env.GOOGLE_HEALTH_CLIENT_SECRET;
  if (!secret) throw new Error("GOOGLE_HEALTH_CLIENT_SECRET is not configured");
  // Derived rather than used raw, so this signature can never be mistaken
  // for anything else made with the client secret.
  return createHmac("sha256", secret).update("wearable-oauth-state-v1").digest();
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export function createOAuthState(memberId: number, now: number = Date.now()): string {
  const payload = `${memberId}.${now + STATE_TTL_MS}.${randomBytes(8).toString("hex")}`;
  return `${payload}.${sign(payload)}`;
}

/** The member id the state was made for, or null if forged, garbled or expired. */
export function verifyOAuthState(state: string, now: number = Date.now()): number | null {
  const parts = state.split(".");
  if (parts.length !== 4) return null;
  const [memberIdText, expiresText, nonce, signature] = parts;
  const payload = `${memberIdText}.${expiresText}.${nonce}`;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const memberId = Number(memberIdText);
  const expires = Number(expiresText);
  if (!Number.isInteger(memberId) || memberId <= 0 || !Number.isFinite(expires) || now > expires) return null;
  return memberId;
}
