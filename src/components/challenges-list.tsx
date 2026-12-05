"use client";

import { useState } from "react";
import Link from "next/link";
import type { ChallengeSummary } from "@/lib/challenges";
import type { ChallengeStatus } from "@/lib/challenge-scoring";

type Filter = "all" | "mine";

const STATUS_ORDER: ChallengeStatus[] = ["active", "upcoming", "finished"];
const STATUS_HEADINGS: Record<ChallengeStatus, string> = {
  active: "Running now",
  upcoming: "Starting soon",
  finished: "Recently finished",
};

export function formatChallengeDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function ProgressBar({ value, target }: { value: number; target: number }) {
  const pct = Math.min(100, Math.round((value / target) * 100));
  return (
    <div className="mt-2">
      <div className="h-2 w-full overflow-hidden rounded-full bg-card-light-border" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={target}>
        <div className="h-full rounded-full bg-card-light-foreground" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-xs text-card-light-muted">
        {value} of {target} sessions{value >= target ? " · target hit" : ""}
      </p>
    </div>
  );
}

export function ChallengesList({ challenges, homeGym }: { challenges: ChallengeSummary[]; homeGym: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const visible = filter === "mine" ? challenges.filter((c) => c.gym === homeGym) : challenges;

  return (
    <div className="space-y-4">
      <div className="card-light flex gap-1 p-1" role="tablist" aria-label="Which challenges">
        {(["all", "mine"] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${filter === f ? "bg-card-light-foreground text-white" : "text-card-light-muted"}`}
          >
            {f === "all" ? "All" : homeGym}
          </button>
        ))}
      </div>

      {visible.length === 0 && (
        <div className="card-light p-5 text-center">
          <p className="text-sm font-semibold">No challenges right now</p>
          <p className="mt-1 text-sm text-card-light-muted">New ones appear here as soon as they&apos;re set. Check back soon.</p>
        </div>
      )}

      {STATUS_ORDER.map((status) => {
        const group = visible.filter((c) => c.status === status);
        if (group.length === 0) return null;
        return (
          <section key={status} className="space-y-3">
            <h2 className="px-1 text-center text-sm font-semibold text-white">{STATUS_HEADINGS[status]}</h2>
            {group.map((c) => (
              <Link key={c.id} href={`/challenges/${c.id}`} prefetch={false} className="card-light block p-5 text-center">
                {c.joined && <span className="mb-2 inline-block rounded-full bg-card-light-foreground px-2 py-0.5 text-xs font-semibold text-white">Joined</span>}
                <p className="text-sm font-semibold">{c.title}</p>
                <p className="mt-1 text-xs text-card-light-muted">
                  {c.target} sessions · {formatChallengeDate(c.startsOn)} to {formatChallengeDate(c.endsOn)} · {c.gym ?? "Every gym"} ·{" "}
                  {c.participantCount} joined
                </p>
                {c.joined && c.myProgress !== null && <ProgressBar value={c.myProgress} target={c.target} />}
              </Link>
            ))}
          </section>
        );
      })}
    </div>
  );
}
