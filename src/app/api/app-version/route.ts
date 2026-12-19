import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getLatestVersion } from "@/lib/app-update/latest-version";

const platformSchema = z.enum(["ios", "android"]);

// The newest version in the stores, for Home's "Update available" banner.
export async function GET(request: NextRequest) {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) {
    return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(user.id, "/api/app-version");
  if (!rateLimit.allowed) {
    return NextResponse.json({ status: "error", message: "Too many requests. Slow down." }, { status: 429 });
  }

  const platform = platformSchema.safeParse(request.nextUrl.searchParams.get("platform"));
  if (!platform.success) {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  try {
    return NextResponse.json({ status: "ok", latestVersion: await getLatestVersion(platform.data) });
  } catch (error) {
    console.error("[app-version] lookup failed", { platform: platform.data, error: (error as Error).message });
    return NextResponse.json({ status: "error", message: "Could not check for updates." }, { status: 502 });
  }
}
