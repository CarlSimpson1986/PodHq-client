import { describe, it, expect } from "vitest";
import { challengeStatus, rankParticipants } from "./challenge-scoring";

describe("rankParticipants", () => {
  it("counts at most one session per UK day", () => {
    const ranked = rankParticipants(
      [{ memberId: 1, joinedAt: "2026-01-01T00:00:00Z" }],
      [
        { member_id: 1, attempted_at: "2026-01-05T08:00:00Z" },
        { member_id: 1, attempted_at: "2026-01-05T18:00:00Z" },
        { member_id: 1, attempted_at: "2026-01-06T08:00:00Z" },
      ]
    );
    expect(ranked[0].sessions).toBe(2);
  });

  it("splits days on UK midnight in summer, not UTC midnight", () => {
    // 22:30 and 23:30 UTC on 30 June are 23:30 BST on 30 June and 00:30 BST on 1 July: two UK days.
    const ranked = rankParticipants(
      [{ memberId: 1, joinedAt: "2026-06-01T00:00:00Z" }],
      [
        { member_id: 1, attempted_at: "2026-06-30T22:30:00Z" },
        { member_id: 1, attempted_at: "2026-06-30T23:30:00Z" },
      ]
    );
    expect(ranked[0].sessions).toBe(2);
  });

  it("breaks ties by who reached the count first, then who joined first", () => {
    const ranked = rankParticipants(
      [
        { memberId: 1, joinedAt: "2026-01-01T00:00:00Z" },
        { memberId: 2, joinedAt: "2026-01-02T00:00:00Z" },
        { memberId: 3, joinedAt: "2026-01-01T00:00:00Z" },
        { memberId: 4, joinedAt: "2026-01-03T00:00:00Z" },
      ],
      [
        { member_id: 1, attempted_at: "2026-01-05T12:00:00Z" },
        { member_id: 2, attempted_at: "2026-01-05T09:00:00Z" },
      ]
    );
    expect(ranked.map((r) => r.memberId)).toEqual([2, 1, 3, 4]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });

  it("ignores unlocks from people who haven't joined", () => {
    const ranked = rankParticipants([{ memberId: 1, joinedAt: "2026-01-01T00:00:00Z" }], [{ member_id: 9, attempted_at: "2026-01-05T08:00:00Z" }]);
    expect(ranked).toEqual([{ memberId: 1, sessions: 0, rank: 1 }]);
  });
});

describe("challengeStatus", () => {
  it("is active on both the first and last day", () => {
    expect(challengeStatus("2026-01-10", "2026-01-20", null, "2026-01-10")).toBe("active");
    expect(challengeStatus("2026-01-10", "2026-01-20", null, "2026-01-20")).toBe("active");
    expect(challengeStatus("2026-01-10", "2026-01-20", null, "2026-01-21")).toBe("finished");
    expect(challengeStatus("2026-01-10", "2026-01-20", null, "2026-01-09")).toBe("upcoming");
  });

  it("treats ended-early as finished", () => {
    expect(challengeStatus("2026-01-10", "2026-01-20", "2026-01-12T10:00:00Z", "2026-01-12")).toBe("finished");
  });
});
