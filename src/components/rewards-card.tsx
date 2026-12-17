import Link from "next/link";
import { SparkleIcon } from "@/components/icons";
import { VISITS_PER_REWARD, visitCardMessage, type VisitCard } from "@/lib/rewards/visit-card";

// Home's Rewards card (2026-12-17): the visit card. Not shown when
// rewards are unavailable (staff accounts, or a gym that opted out).
export function RewardsCard({ card }: { card: VisitCard }) {
  return (
    <Link href="/rewards" prefetch={false} className="card-light flex flex-col items-center p-5 text-center">
      <SparkleIcon className="h-6 w-6 text-card-light-foreground" />
      <p className="mt-2 text-base font-semibold">
        Rewards · {card.onCard} of {VISITS_PER_REWARD} visits
      </p>
      <VisitStamps filled={card.onCard} className="mt-3" />
      <p className="mt-3 text-sm text-card-light-muted">{visitCardMessage(card)}</p>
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
