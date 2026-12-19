import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSessionClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { APP_LOCK_COOKIE } from "@/lib/app-lock/state";

// Turns the app lock on or off for this phone (2026-12-19). A cookie set
// here rather than by the page, because iPhones drop page-set cookies
// after 7 days, which would quietly turn the lock off. Nothing is stored
// about the member.
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export async function POST(request: Request) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(user.id, "/api/app-lock");
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  const body: unknown = await request.json().catch(() => null);
  const enabled = typeof body === "object" && body !== null && "enabled" in body ? body.enabled : null;
  if (typeof enabled !== "boolean") {
    return NextResponse.json({ status: "error", message: "Something went wrong." }, { status: 400 });
  }

  const cookieStore = await cookies();
  if (enabled) {
    cookieStore.set(APP_LOCK_COOKIE, "1", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: MAX_AGE_SECONDS,
    });
  } else {
    cookieStore.delete(APP_LOCK_COOKIE);
  }
  return NextResponse.json({ status: "ok" });
}
