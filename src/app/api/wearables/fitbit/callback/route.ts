import { NextResponse, type NextRequest } from "next/server";
import { exchangeCodeForTokens } from "@/lib/wearables/google-health";
import { saveWearableConnection } from "@/lib/data/wearables";
import { oauthStateProblem, verifyOAuthState, type OAuthClient } from "@/lib/wearables/oauth-state";

// Google sends the member back here after they allow access. The member
// comes from the signed state that /connect made
// (src/lib/wearables/oauth-state.ts), not a session cookie, because the
// sign-in runs in a separate browser panel with no app session.
//
// Started in the phone app (2026-12-17): the sign-in ran in an in-app
// browser panel, so this page hands the member straight back into the
// app with a myfitpod:// link (registered in AndroidManifest.xml and
// Info.plist; the app's NativeLinkHandler closes the panel and opens
// Health). A "Return to the app" button is there too, in case the phone
// waits for a tap before leaving the page. Started on the website: a
// plain page with a link to Health, as before.

type Outcome = "connected" | "declined" | "failed" | "expired";

const MESSAGES: Record<Outcome, { title: string; message: string; status: number }> = {
  connected: { title: "Connected", message: "Your Fitbit is connected. Your steps will appear on your Health page shortly.", status: 200 },
  declined: { title: "Not connected", message: "You didn't allow access, so nothing was connected.", status: 200 },
  failed: { title: "Not connected", message: "Something went wrong. Please try again.", status: 500 },
  expired: { title: "That sign-in has expired", message: "Please tap Connect again.", status: 400 },
};

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function page(outcome: Outcome, client: OAuthClient | "unknown"): NextResponse {
  const { title, message, status } = MESSAGES[outcome];
  const appLink = `myfitpod://health?fitbit=${outcome}`;
  const appButton = `<p><a href="${appLink}" style="display:inline-block;padding:0.75rem 1.25rem;background:#000;color:#fff;border-radius:0.5rem;text-decoration:none;">Return to My Fit Pod</a></p>`;
  const webLink = `<p><a href="/health?fitbit=${outcome}">Open your Health page</a></p>`;
  const action =
    client === "app"
      ? `${appButton}\n<script>window.location.replace(${JSON.stringify(appLink)});</script>`
      : client === "web"
        ? webLink
        : // Can't tell where they started (the state was refused): offer both.
          `${appButton}\n${webLink}`;
  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 28rem; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.5;">
<h1 style="font-size: 1.25rem;">${escapeHtml(title)}</h1>
<p>${escapeHtml(message)}</p>
${action}
</body>
</html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const state = searchParams.get("state") ?? "";
  const verified = verifyOAuthState(state);
  if (!verified) {
    // Which check failed, so a refused connection can be diagnosed from
    // the logs. The state itself is never logged.
    console.error("[wearables] Google Health callback refused", {
      problem: oauthStateProblem(state),
      host: request.headers.get("host"),
      hasCode: searchParams.has("code"),
      googleError: searchParams.get("error"),
    });
    return page("expired", "unknown");
  }
  const { memberId, client } = verified;

  // Declining on Google's screen is a normal outcome, not an error.
  if (searchParams.get("error")) {
    return page("declined", client);
  }

  const code = searchParams.get("code");
  if (!code) {
    console.error("[wearables] Google Health callback had no code", { memberId });
    return page("failed", client);
  }

  try {
    const { refreshToken } = await exchangeCodeForTokens(code);
    await saveWearableConnection(memberId, refreshToken);
  } catch (err) {
    console.error("[wearables] failed to complete Google Health connection", { memberId, error: (err as Error).message });
    return page("failed", client);
  }

  return page("connected", client);
}
