import { cookies } from "next/headers";
import type { GymName } from "@/lib/gym";
import { GUEST_GYM_COOKIE, isGymName } from "@/lib/guest-gym";

// A ?gym= link wins, then the remembered choice, then nothing: no default
// gym, so a visitor is never shown another gym's prices as if they were
// their own.
export async function resolveGuestGym(param: string | undefined): Promise<GymName | null> {
  if (isGymName(param)) return param;
  const remembered = (await cookies()).get(GUEST_GYM_COOKIE)?.value;
  return isGymName(remembered) ? remembered : null;
}
