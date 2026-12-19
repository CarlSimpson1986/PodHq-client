// Visit card (Carl, 15 December 2026): every 10 visits adds one free
// session credit, then the card starts again. A visit is a London day
// with at least one successful unlock of a booked room (pod or recovery),
// which the unlock route only allows during that booking. Pure, so it
// can be tested; src/lib/rewards/award.ts does the database work.

export const VISITS_PER_REWARD = 10;

// Everyone starts at zero (Carl: it's a new app). Visits before this
// London date don't count.
export const REWARDS_START_DATE = "2026-12-15";

/**
 * Whether a successful unlock is a visit. The main door alone isn't (Hove,
 * Croydon): the member has to open the room they booked (Carl, 2026-12-19).
 * The unlock route prefixes main door entries in the access log.
 */
export function unlockCountsAsVisit(doorResponse: string | null): boolean {
  return !doorResponse?.startsWith("main door:");
}

export interface VisitCard {
  /** Visits on the current card, 0 to 9. */
  onCard: number;
  /** Visits still needed for the next free session, 1 to 10. */
  toNext: number;
  /** Free sessions earned so far. */
  earned: number;
}

export function visitCard(totalVisits: number): VisitCard {
  const visits = Math.max(0, Math.floor(totalVisits));
  const onCard = visits % VISITS_PER_REWARD;
  return {
    onCard,
    toNext: VISITS_PER_REWARD - onCard,
    earned: Math.floor(visits / VISITS_PER_REWARD),
  };
}

/** One line for the Home card and the Rewards page. */
export function visitCardMessage(card: VisitCard): string {
  if (card.onCard === 0 && card.earned === 0) {
    return `Every ${VISITS_PER_REWARD} visits earns you a free session.`;
  }
  if (card.onCard === 0) {
    return `Free session added. Your next card starts with your next visit.`;
  }
  return `${card.toNext} more ${card.toNext === 1 ? "visit" : "visits"} for a free session.`;
}
