import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { checkRateLimit } from "@/lib/rate-limit";
import { buildAuthorizationUrl } from "@/lib/wearables/google-health";
import { createOAuthState } from "@/lib/wearables/oauth-state";

// Starts the OAuth flow — a plain top-level GET navigation (a link/button
// on the Profile page, not a fetch), since the member's browser needs to
// actually navigate to Google's consent screen.
export async function GET(request: NextRequest) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const rateLimit = await checkRateLimit(user.id, "/api/wearables/fitbit/connect");
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return NextResponse.redirect(new URL("/health", request.url));
  }

  // Signed state naming this member (src/lib/wearables/oauth-state.ts),
  // not a cookie: in the Android app Google's sign-in opens in Chrome,
  // which has neither the app's session nor its cookies (2026-12-15).
  return NextResponse.redirect(buildAuthorizationUrl(createOAuthState(member.id)));
}
