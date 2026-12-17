"use client";

import { useState, type ComponentType } from "react";
import Link from "next/link";
import type { Membership } from "@/lib/data/member";
import { BottomNav } from "@/components/bottom-nav";
import { PodAssistBubble } from "@/components/pod-assist-bubble";
import {
  CoinIcon,
  IdCardIcon,
  GiftIcon,
  DumbbellIcon,
  ChevronRightIcon,
  LogoutIcon,
  PinIcon,
  LockIcon,
  HeartPulseIcon,
  TrophyIcon,
  SparkleIcon,
} from "@/components/icons";

// Defensive display only — GENDER_OPTIONS (lib/validation/access.ts) is
// already clean, human-readable text ("Prefer not to say", not
// "prefer_not_to_say"), so a real signup through /access/contact never
// produces a raw enum value here. Found live 2026-09-08 on a dev/test
// account whose gender value predates that clean format; this stops any
// future stray value (bad seed data, a manual DB edit, a schema-era
// mismatch) from ever surfacing as raw snake_case to a real member.
function formatGender(value: string): string {
  if (!/^[a-z0-9_]+$/.test(value)) return value;
  return value.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

// timeZone pinned — see bookings-view.tsx's formatSlot for why (same
// hydration-mismatch bug, found live 2026-08-17).
function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

// First letter of the first and last words — "Pilot Test Member" -> "PM",
// "Carl Simpson" -> "CS", a single word -> just that letter. Matches
// GymFlow's own initials-avatar treatment on its Profile screen.
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0][0].toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function ListRow({
  href,
  label,
  icon: Icon,
  badge,
}: {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  badge?: { text: string; tone: "pending" | "done" };
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 border-b border-card-light-border px-4 py-3.5 last:border-b-0 hover:bg-card-border/10"
    >
      <Icon className="h-5 w-5 shrink-0 text-card-light-muted" />
      <span className="flex-1 text-sm font-medium">{label}</span>
      {badge && (
        <span
          className={`text-xs font-semibold ${badge.tone === "pending" ? "text-danger" : "text-card-light-muted"}`}
        >
          {badge.text}
        </span>
      )}
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-card-light-muted" />
    </Link>
  );
}

function formatAddress(parts: (string | null)[]) {
  const filled = parts.filter(Boolean);
  return filled.length > 0 ? filled.join(", ") : null;
}

export function ProfileView({
  memberName,
  email,
  gym,
  mobileNumber,
  gender,
  addressLine1,
  addressLine2,
  addressCity,
  addressPostcode,
  emergencyContactName,
  emergencyContactPhone,
  waiverSignedAt,
  membership,
  accessComplete,
}: {
  memberName: string;
  email: string | null;
  gym: string;
  mobileNumber: string | null;
  gender: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  addressCity: string | null;
  addressPostcode: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  waiverSignedAt: string | null;
  membership: Membership | null;
  accessComplete: boolean;
}) {
  const [membershipState, setMembershipState] = useState(membership);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const [contactName, setContactName] = useState(emergencyContactName ?? "");
  const [contactPhone, setContactPhone] = useState(emergencyContactPhone ?? "");
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSaved, setContactSaved] = useState(false);

  async function saveEmergencyContact() {
    setSavingContact(true);
    setContactError(null);
    setContactSaved(false);
    try {
      const res = await fetch("/api/member/emergency-contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: contactName, phone: contactPhone }),
      });
      const body = await res.json();
      if (body.status !== "ok") {
        setContactError(body.message ?? "Could not save emergency contact.");
        return;
      }
      setContactSaved(true);
    } catch {
      setContactError("Something went wrong. Try again.");
    } finally {
      setSavingContact(false);
    }
  }

  async function cancelMembership() {
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch("/api/membership/cancel", { method: "POST" });
      const body = await res.json();
      if (body.status !== "ok") {
        setCancelError(body.message ?? "Could not cancel membership.");
        return;
      }
      // Optimistic — the webhook is the real source of truth and updates
      // the DB row shortly after, but there's no reason to make the member
      // wait here for something Stripe has already confirmed.
      setMembershipState(null);
    } catch {
      setCancelError("Something went wrong. Try again.");
    } finally {
      setCancelling(false);
    }
  }

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      // Belt-and-suspenders alongside the service worker's own allowlist
      // (see public/sw.js) — clears any page HTML the SW cached under an
      // older version, so a shared device doesn't risk serving the next
      // person who logs in a cached copy of this member's profile/bookings.
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key.startsWith("podhq-client-")).map((key) => caches.delete(key)));
      }
      // window.location, not router.push — a full reload is what actually
      // clears Next's in-memory Client Cache (staleTimes.dynamic, see
      // next.config.ts). router.push alone would leave this member's
      // cached Dashboard/Training/Nutrition pages sitting in memory for
      // the next person to log in on this device to briefly see.
      window.location.href = "/login";
    } catch {
      setLoggingOut(false);
    }
  }

  return (
    <main className="flex min-h-full flex-1 flex-col">
      <div className="bg-card px-6 pb-8 pt-12 sm:pt-16">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-2xl font-semibold text-foreground">Profile</h1>
        </div>
      </div>

      <div className="flex-1 space-y-4 px-6 pb-24 pt-8">
        <div className="mx-auto w-full max-w-md space-y-4">
          <div className="card-light flex items-center gap-4 p-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-card-light-border text-lg font-semibold">
              {initials(memberName)}
            </div>
            <div>
              <p className="text-base font-semibold">{memberName}</p>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-card-light-muted">
                <PinIcon className="h-3.5 w-3.5" />
                {gym}
              </p>
            </div>
          </div>

          {membershipState ? (
            <div className="card-light p-4">
              <p className="text-base font-semibold">{membershipState.tier_name}</p>
              <p className="mt-1 text-sm text-card-light-muted">
                {membershipState.credits_per_period} credits / month
                {membershipState.current_period_end && ` — renews ${formatDate(membershipState.current_period_end)}`}
              </p>
              {cancelError && <p className="mt-2 text-sm text-danger">{cancelError}</p>}
              <button
                onClick={cancelMembership}
                disabled={cancelling}
                className="mt-3 rounded-lg border border-card-light-border px-4 py-2 text-sm font-semibold text-card-light-foreground hover:bg-card-light-foreground hover:text-white disabled:opacity-50"
              >
                {cancelling ? "Cancelling..." : "Cancel membership"}
              </button>
            </div>
          ) : (
            <div className="card-light border-2 border-card-light-foreground p-5">
              <p className="text-base font-semibold">Get Your Membership</p>
              <p className="mt-1 text-sm text-card-light-muted">Get started with a monthly credit allowance.</p>
              <Link
                href="/buy-membership"
                className="mt-3 inline-block rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Get Membership
              </Link>
            </div>
          )}

          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Account</h2>
            <div className="card-light">
              <ListRow href="/buy-membership" label="Memberships" icon={IdCardIcon} />
              <ListRow href="/buy-credits" label="Credit Packs" icon={CoinIcon} />
              <ListRow href="/gift-voucher" label="Gift Voucher" icon={GiftIcon} />
              <ListRow
                href="/access"
                label="Access"
                icon={LockIcon}
                badge={accessComplete ? { text: "Complete", tone: "done" } : { text: "Action needed", tone: "pending" }}
              />
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Booking</h2>
            <div className="card-light">
              <ListRow href="/bookings" label="Bookings" icon={DumbbellIcon} />
            </div>
          </section>

          {/* Health/Leaderboard's real home now (2026-09-01) — Profile is
              always reachable via the bottom nav, unlike the MoreMenu
              dropdown these used to live behind on Health/Leaderboard/
              Professionals themselves, which is removed now that this
              exists (see those pages). */}
          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Activity</h2>
            <div className="card-light">
              <ListRow href="/health" label="Health" icon={HeartPulseIcon} />
              <ListRow href="/community" label="Community" icon={TrophyIcon} />
              <ListRow href="/rewards" label="Rewards" icon={SparkleIcon} />
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your details</h2>
            <div className="card-light space-y-3 p-4 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-card-light-muted">Email</span>
                <span className="text-right font-medium">{email ?? "Not provided"}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-card-light-muted">Mobile</span>
                <span className="text-right font-medium">{mobileNumber ?? "Not provided"}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-card-light-muted">Gender</span>
                <span className="text-right font-medium">{gender ? formatGender(gender) : "Not provided"}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-card-light-muted">Address</span>
                <span className="text-right font-medium">
                  {formatAddress([addressLine1, addressLine2, addressCity, addressPostcode]) ?? "Not provided"}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-card-light-muted">Waiver signed</span>
                <span className="text-right font-medium">{waiverSignedAt ? formatDate(waiverSignedAt) : "Not signed"}</span>
              </div>
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Emergency contact
            </h2>
            <div className="card-light space-y-3 p-4">
              <p className="text-sm text-card-light-muted">
                Optional — who we should try to reach if you&apos;re unable to call for help yourself.
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-card-light-muted">Name</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Not provided"
                  className="w-full rounded-lg border border-card-light-border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-card-light-muted">Phone number</label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Not provided"
                  className="w-full rounded-lg border border-card-light-border px-3 py-2 text-sm"
                />
              </div>
              {contactError && <p className="text-sm text-danger">{contactError}</p>}
              {contactSaved && !contactError && <p className="text-sm text-card-light-muted">Saved.</p>}
              <button
                onClick={saveEmergencyContact}
                disabled={savingContact}
                className="w-full rounded-lg bg-card-light-foreground px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {savingContact ? "Saving..." : "Save"}
              </button>
            </div>
          </section>

          <button
            onClick={logout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-danger hover:opacity-80 disabled:opacity-50"
          >
            <LogoutIcon className="h-4 w-4" />
            {loggingOut ? "Logging out..." : "Log Out"}
          </button>

          {/* Apple Guideline 5.1.1(v) (2026-10-01) — deletion has to be
              reachable from inside the app, not just via /delete-account's
              public URL (which exists for Google Play's web requirement). */}
          <Link
            href="/delete-account"
            className="block py-2 text-center text-xs font-medium text-muted-foreground underline hover:opacity-80"
          >
            Delete account
          </Link>
        </div>
      </div>
      <PodAssistBubble />
      <BottomNav />
    </main>
  );
}
