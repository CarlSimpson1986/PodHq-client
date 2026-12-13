import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, hasPremium } from "@/lib/data/member";
import { startElsewhereSession } from "@/lib/coach/workout-session";
import { startElsewhereSchema } from "@/lib/validation/workout";
import { checkRateLimit } from "@/lib/rate-limit";

// "Track any workout" (2026-12-13): starts, or resumes, a Pod Coach workout
// with no booking, using the kit the member says they have with them. The
// kit is saved as their home kit (coach_profiles.home_equipment). Same
// session -> rate limit -> member -> premium shape as /generate.
export async function POST(request: Request) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(user.id, "/api/member/workout/start-elsewhere");
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) {
    return NextResponse.json({ status: "error", message: "No member profile found." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  const parsed = startElsewhereSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  if (!(await hasPremium(member))) {
    return NextResponse.json({ status: "error", message: "AI Coach requires an active trial or membership." }, { status: 403 });
  }

  try {
    const equipment = [...new Set(parsed.data.equipment)];
    const { detail, resumed } = await startElsewhereSession(member.id, member.name, equipment, parsed.data.harder === true);
    return NextResponse.json({ status: "ok", sessionId: detail.sessionId, resumed });
  } catch (error) {
    const message = (error as Error).message;
    if (message === "coach_profile_missing") {
      return NextResponse.json({ status: "error", message: "coach_profile_missing" }, { status: 409 });
    }
    console.error("[workout-start-elsewhere] failed", { error: message });
    return NextResponse.json({ status: "error", message: "Something went wrong." }, { status: 500 });
  }
}
