"use client";

import { useState, type ReactNode } from "react";

export type CommunityTab = "challenges" | "leaderboard";

const TABS: { key: CommunityTab; label: string }[] = [
  { key: "challenges", label: "Challenges" },
  { key: "leaderboard", label: "Leaderboard" },
];

// Both panels are rendered on the server and passed in; this only
// switches which one shows. The URL keeps ?tab= in sync so a shared or
// refreshed link opens on the same tab.
export function CommunityTabs({ initialTab, challenges, leaderboard }: { initialTab: CommunityTab; challenges: ReactNode; leaderboard: ReactNode }) {
  const [tab, setTab] = useState<CommunityTab>(initialTab);

  function select(next: CommunityTab) {
    setTab(next);
    window.history.replaceState(null, "", next === "challenges" ? "/community" : `/community?tab=${next}`);
  }

  return (
    <div className="space-y-4 text-center">
      <div className="card-light flex gap-1 p-1" role="tablist" aria-label="Community">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => select(t.key)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${tab === t.key ? "bg-card-light-foreground text-white" : "text-card-light-muted"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{tab === "challenges" ? challenges : leaderboard}</div>
    </div>
  );
}
