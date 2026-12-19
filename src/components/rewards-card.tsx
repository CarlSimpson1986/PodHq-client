import Link from "next/link";
import { ChevronRightIcon } from "@/components/icons";
import { VISITS_PER_REWARD, visitCardMessage, type VisitCard } from "@/lib/rewards/visit-card";

// The visit card in Home's header (moved up from near the bottom of the
// page 2026-12-19, Carl: it's an incentive, so it has to be seen). Not
// shown when rewards are unavailable (staff accounts, or a gym that opted
// out).
export function RewardsHeader({ card }: { card: VisitCard }) {
  return (
    <Link href="/rewards" prefetch={false} className="mt-4 flex items-center gap-3 rounded-lg border border-white/20 px-4 py-3 hover:bg-white/5">
      <div className="flex-1">
        <p className="text-sm font-semibold text-foreground">
          {card.onCard} of {VISITS_PER_REWARD} visits
        </p>
        <VisitStamps filled={card.onCard} dark className="mt-2" />
        <p className="mt-2 text-sm text-muted-foreground">{visitCardMessage(card)}</p>
      </div>
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/** A row of 10 stamps, the first `filled` of them filled in. */
export function VisitStamps({ filled, className = "", dark = false }: { filled: number; className?: string; dark?: boolean }) {
  const on = dark ? "bg-white" : "bg-card-light-foreground";
  const off = dark ? "border border-white/40" : "border border-card-light-border";
  return (
    <div className={`flex gap-1.5 ${className}`} role="img" aria-label={`${filled} of ${VISITS_PER_REWARD} visits`}>
      {Array.from({ length: VISITS_PER_REWARD }, (_, i) => (
        <span key={i} className={`h-4 w-4 rounded-full ${i < filled ? on : off}`} />
      ))}
    </div>
  );
}
