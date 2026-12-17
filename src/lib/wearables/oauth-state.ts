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

// 30 minutes (was 10 until 2026-12-17): signing in to Google on a phone,
// sometimes with a password reset or 2-step check, can take a while.
const STATE_TTL_MS = 30 * 60 * 1000;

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

// Where the sign-in started: "app" (the Android/iPhone app, which opens
// Google in an in-app browser panel and wants to be sent back with a
// myfitpod:// link) or "web" (a normal browser, 2026-12-17).
export type OAuthClient = "app" | "web";

export function createOAuthState(memberId: number, client: OAuthClient = "web", now: number = Date.now()): string {
  const payload = `${memberId}.${now + STATE_TTL_MS}.${randomBytes(8).toString("hex")}.${client}`;
  return `${payload}.${sign(payload)}`;
}

export type OAuthStateProblem = "missing" | "malformed" | "bad_signature" | "expired";

/** Why a state was refused, for the logs (never logs the state itself). Null if it's fine. */
export function oauthStateProblem(state: string, now: number = Date.now()): OAuthStateProblem | null {
  if (!state) return "missing";
  const parts = state.split(".");
  if (parts.length !== 5) return "malformed";
  const [memberIdText, expiresText, nonce, client, signature] = parts;
  const payload = `${memberIdText}.${expiresText}.${nonce}.${client}`;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "bad_signature";
  const memberId = Number(memberIdText);
  const expires = Number(expiresText);
  if (!Number.isInteger(memberId) || memberId <= 0 || !Number.isFinite(expires)) return "malformed";
  if (client !== "app" && client !== "web") return "malformed";
  if (now > expires) return "expired";
  return null;
}

export interface VerifiedOAuthState {
  memberId: number;
  client: OAuthClient;
}

/** Who the state was made for and where they started, or null if forged, garbled or expired. */
export function verifyOAuthState(state: string, now: number = Date.now()): VerifiedOAuthState | null {
  if (oauthStateProblem(state, now) !== null) return null;
  const parts = state.split(".");
  return { memberId: Number(parts[0]), client: parts[3] as OAuthClient };
}
