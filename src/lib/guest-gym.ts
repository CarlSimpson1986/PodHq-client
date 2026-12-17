import { GYM_NAMES, type GymName } from "@/lib/gym";

// The gym a signed-out visitor picked while browsing Shop (2026-12-17).
// Before this, guests always started on GYM_NAMES[0] (Aylesbury
// Berryfields) and lost their choice on every page; Carl wanted the shop to
// stay on the visitor's own gym. Signed-in members always use their home
// gym and never read this.
export const GUEST_GYM_COOKIE = "guest_gym";

export function isGymName(value: string | undefined | null): value is GymName {
  return !!value && (GYM_NAMES as readonly string[]).includes(value);
}
