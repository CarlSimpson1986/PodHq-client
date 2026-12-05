import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { getMemberByAuthUserId, type Member } from "@/lib/data/member";
import { checkRateLimit } from "@/lib/rate-limit";
import { joinChallenge, leaveChallenge, type JoinResult } from "@/lib/challenges";

type JoinResponse = { status: "ok" } | { status: "error"; message: string };

const JOIN_ERRORS: Record<Exclude<JoinResult, "ok">, { message: string; status: number }> = {
  not_found: { message: "Challenge not found.", status: 404 },
  finished: { message: "This challenge has finished.", status: 409 },
};

type Resolved = { error: NextResponse<JoinResponse> } | { member: Member };

async function resolveMember(): Promise<Resolved> {
  const session = await createSessionClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return { error: NextResponse.json<JoinResponse>({ status: "error", message: "Not signed in." }, { status: 401 }) };

  const rateLimit = await checkRateLimit(user.id, "/api/member/challenges/join");
  if (!rateLimit.allowed) {
    return { error: NextResponse.json<JoinResponse>({ status: "error", message: "Too many requests. Slow down." }, { status: 429 }) };
  }

  const member = await getMemberByAuthUserId(user.id);
  if (!member) return { error: NextResponse.json<JoinResponse>({ status: "error", message: "No member profile found." }, { status: 403 }) };
  return { member };
}

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse<JoinResponse>> {
  const resolved = await resolveMember();
  if ("error" in resolved) return resolved.error;
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ status: "error", message: "Invalid challenge." }, { status: 400 });

  try {
    const result = await joinChallenge(id, resolved.member.id, resolved.member.gym);
    if (result !== "ok") {
      const { message, status } = JOIN_ERRORS[result];
      return NextResponse.json({ status: "error", message }, { status });
    }
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[challenges-join] failed", { memberId: resolved.member.id, challengeId: id, error: (error as Error).message });
    return NextResponse.json({ status: "error", message: "Something went wrong." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse<JoinResponse>> {
  const resolved = await resolveMember();
  if ("error" in resolved) return resolved.error;
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ status: "error", message: "Invalid challenge." }, { status: 400 });

  try {
    await leaveChallenge(id, resolved.member.id);
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[challenges-leave] failed", { memberId: resolved.member.id, challengeId: id, error: (error as Error).message });
    return NextResponse.json({ status: "error", message: "Something went wrong." }, { status: 500 });
  }
}
