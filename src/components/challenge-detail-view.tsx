"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ChallengeDetail } from "@/lib/challenges";
import { formatChallengeDate, ProgressBar } from "@/components/challenges-list";

const STANDINGS_LIMIT = 20;

export function ChallengeDetailView({ challenge }: { challenge: ChallengeDetail }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/member/challenges/${challenge.id}/join`, { method });
      const body = await res.json();
      if (body.status !== "ok") {
        setError(body.message ?? "Something went wrong. Try again.");
        return;
      }
      setConfirmLeave(false);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const top = challenge.standings.slice(0, STANDINGS_LIMIT);
  const self = challenge.standings.find((s) => s.isSelf);
  const selfOutsideTop = self && self.rank > STANDINGS_LIMIT;

  return (
    <div className="space-y-4">
      <div className="card-light p-5 text-center">
        <p className="text-base font-semibold">{challenge.title}</p>
        {challenge.description && <p className="mt-1 text-sm text-card-light-muted">{challenge.description}</p>}
        <p className="mt-3 text-xs text-card-light-muted">
          {challenge.target} sessions · {formatChallengeDate(challenge.startsOn)} to {formatChallengeDate(challenge.endsOn)} ·{" "}
          {challenge.participantCount} joined
        </p>
        <p className="mt-1 text-xs text-card-light-muted">One session counts per day, each time you unlock the door for a booking.</p>

        {challenge.joined && challenge.myProgress !== null && <ProgressBar value={challenge.myProgress} target={challenge.target} />}

        {challenge.canJoin && (
          <>
            <button
              type="button"
              onClick={() => send("POST")}
              disabled={busy}
              className="mt-4 w-full rounded-lg bg-card-light-foreground px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Joining..." : "Join this challenge"}
            </button>
            <p className="mt-2 text-xs text-card-light-muted">
              Joining shows your first name and last initial to everyone else in this challenge.
            </p>
          </>
        )}

        {challenge.joined && challenge.status !== "finished" && (
          <div className="mt-4">
            {confirmLeave ? (
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => send("DELETE")}
                  disabled={busy}
                  className="rounded-lg border border-danger px-3 py-1.5 text-xs font-semibold text-danger disabled:opacity-50"
                >
                  {busy ? "Leaving..." : "Yes, leave"}
                </button>
                <button type="button" onClick={() => setConfirmLeave(false)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-card-light-muted">
                  Stay in
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmLeave(true)} className="text-xs font-semibold text-card-light-muted underline">
                Leave this challenge
              </button>
            )}
          </div>
        )}

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </div>

      <div className="card-light p-5">
        <p className="text-center text-sm font-semibold">{challenge.status === "finished" ? "Final standings" : "Standings"}</p>
        {top.length === 0 ? (
          <p className="mt-1 text-center text-sm text-card-light-muted">Nobody&apos;s joined yet. Be the first.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {top.map((s) => (
              <li
                key={`${s.rank}-${s.displayName}`}
                className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${s.isSelf ? "bg-card-light-border/60" : ""}`}
              >
                <span className="flex items-center gap-2">
                  <span className="w-5 text-xs font-semibold text-card-light-muted">{s.rank}</span>
                  <span className={s.isSelf ? "font-semibold" : ""}>
                    {s.displayName}
                    {s.isSelf ? " (you)" : ""}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">
                  {s.sessions}/{challenge.target}
                </span>
              </li>
            ))}
          </ul>
        )}
        {selfOutsideTop && self && (
          <p className="mt-3 border-t border-card-light-border pt-2 text-xs text-card-light-muted">
            Your rank: #{self.rank} · {self.sessions}/{challenge.target}
          </p>
        )}
      </div>

      <Link href="/community" prefetch={false} className="block text-center text-sm font-semibold text-white underline">
        Back to Community
      </Link>
    </div>
  );
}
