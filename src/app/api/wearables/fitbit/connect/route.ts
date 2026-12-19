import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId } from "@/lib/data/member";
import { checkRateLimit } from "@/lib/rate-limit";
import { buildAuthorizationUrl } from "@/lib/wearables/google-health";
import { createOAuthState } from "@/lib/wearables/oauth-state";
import { canConnectFitbit } from "@/lib/wearables/fitbit-access";

// Starts the OAuth flow — a plain top-level GET navigation (a link/button
// on the Profile page, not a fetch), since the member's browser needs to
// actually navigate to Google's consent screen.
export async function GET(request: NextRequest) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  const fromApp = request.nextUrl.searchParams.get("app") === "1";

  if (!user) {
    if (fromApp) return NextResponse.json({ status: "error", message: "Please sign in again." }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const rateLimit = await checkRateLimit(user.id, "/api/wearables/fitbit/connect");
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  // The button is hidden too (WearableConnectionCard); this covers a page
  // left open from before.
  if (!(await canConnectFitbit(user.id))) {
    if (fromApp) {
      return NextResponse.json({ status: "error", message: "Fitbit isn't available to connect at the moment." }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/health", request.url));
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    if (fromApp) return NextResponse.json({ status: "error", message: "No member profile on this account." }, { status: 404 });
    return NextResponse.redirect(new URL("/health", request.url));
  }

  // Signed state naming this member (src/lib/wearables/oauth-state.ts),
  // not a cookie: in the phone app Google's sign-in opens in a separate
  // browser panel, which has neither the app's session nor its cookies.
  //
  // The phone app (?app=1, 2026-12-17) fetches the address and opens it
  // in an in-app browser panel itself (@capacitor/browser), the standard
  // way for apps; Google blocks sign-in inside the app's own web view.
  // The callback then sends the member back into the app.
  if (fromApp) {
    return NextResponse.json({ status: "ok", url: buildAuthorizationUrl(createOAuthState(member.id, "app")) });
  }
  return NextResponse.redirect(buildAuthorizationUrl(createOAuthState(member.id, "web")));
}
