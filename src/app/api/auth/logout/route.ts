import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSessionClient();
  // This device only. The default scope is global, which also signed the
  // same account out of podHQ and every other device.
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.json({ status: "ok" });
}
