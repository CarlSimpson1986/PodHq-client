import { NextResponse, type NextRequest } from "next/server";
import { exchangeCodeForTokens } from "@/lib/wearables/google-health";
import { saveWearableConnection } from "@/lib/data/wearables";
import { verifyOAuthState } from "@/lib/wearables/oauth-state";

// Google sends the member back here after they allow access. Rewritten
// 2026-12-15: in the Android app the sign-in runs in Chrome, which has no
// app session, so the member comes from the signed state that /connect
// made (src/lib/wearables/oauth-state.ts) rather than a session cookie.
// The reply is a plain page telling them to go back to the app, since
// Chrome can't hand them back to it.

function page(title: string, message: string, status = 200): NextResponse {
  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 28rem; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.5;">
<h1 style="font-size: 1.25rem;">${title}</h1>
<p>${message}</p>
<p><a href="/health">Open your Health page</a></p>
</body>
</html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const memberId = verifyOAuthState(searchParams.get("state") ?? "");
  if (!memberId) {
    return page("That link has expired", "Go back to the My Fit Pod app and tap Connect again.", 400);
  }

  // Declining on Google's screen is a normal outcome, not an error.
  if (searchParams.get("error")) {
    return page("Not connected", "You didn't allow access, so nothing was connected. Go back to the My Fit Pod app to try again.");
  }

  const code = searchParams.get("code");
  if (!code) {
    return page("Not connected", "Something went wrong. Go back to the My Fit Pod app and try again.", 400);
  }

  try {
    const { refreshToken } = await exchangeCodeForTokens(code);
    await saveWearableConnection(memberId, refreshToken);
  } catch (err) {
    console.error("[wearables] failed to complete Google Health connection", { memberId, error: (err as Error).message });
    return page("Not connected", "Something went wrong. Go back to the My Fit Pod app and try again.", 500);
  }

  return page("Connected", "Your Fitbit is connected. Go back to the My Fit Pod app: your steps will appear on your Health page shortly.");
}
