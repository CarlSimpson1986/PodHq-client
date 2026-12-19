import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSessionClient } from "@/lib/supabase/server";
import { APP_LOCK_COOKIE } from "@/lib/app-lock/state";

export async function POST() {
  const supabase = await createSessionClient();
  // This device only. The default scope is global, which also signed the
  // same account out of podHQ and every other device.
  await supabase.auth.signOut({ scope: "local" });
  // Sign-out is also the way past an app lock that won't open, so it turns
  // the lock off; otherwise signing back in would hit the same lock.
  (await cookies()).delete(APP_LOCK_COOKIE);
  return NextResponse.json({ status: "ok" });
}
