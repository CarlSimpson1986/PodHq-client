import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, hasPremium } from "@/lib/data/member";
import { setUnlockedExerciseCategories } from "@/lib/coach/workout-session";
import { harderCategoriesSchema } from "@/lib/validation/workout";
import { checkRateLimit } from "@/lib/rate-limit";

// Harder-exercise categories ticked on the Coach profile (2026-12-13).
// Same session -> rate limit -> member -> premium shape as the workout
// routes. Reads and writes only the member's own coach profile.
export async function POST(request: Request) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();

  if (!user) {
    return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(user.id, "/api/member/coach/harder-categories");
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

  const parsed = harderCategoriesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  if (!(await hasPremium(member))) {
    return NextResponse.json({ status: "error", message: "AI Coach requires an active trial or membership." }, { status: 403 });
  }

  try {
    await setUnlockedExerciseCategories(member.id, parsed.data.categories);
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    const message = (error as Error).message;
    if (message === "coach_profile_missing") {
      return NextResponse.json({ status: "error", message: "coach_profile_missing" }, { status: 409 });
    }
    console.error("[harder-categories] failed", { error: message });
    return NextResponse.json({ status: "error", message: "Something went wrong." }, { status: 500 });
  }
}
