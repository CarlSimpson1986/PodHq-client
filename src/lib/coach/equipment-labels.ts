import type { HomeKitType } from "@/lib/coach/types";

// Member-facing names for each equipment type, for the "what have you got
// with you?" picker (2026-12-13). Order is the order shown.
export const EQUIPMENT_LABELS: Record<HomeKitType, string> = {
  dumbbells: "Dumbbells",
  kettlebells: "Kettlebells",
  bench: "Bench, box or sturdy step",
  pull_up_bar: "Pull-up bar",
  dip_bars: "Dip bars or parallettes",
  barbell_rack: "Barbell and rack",
  cable_machine: "Cable machine",
  leg_extension_curl_machine: "Leg extension / curl machine",
};
