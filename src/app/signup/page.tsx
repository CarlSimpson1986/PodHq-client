"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { PasswordInput } from "@/components/password-input";
import { PageHero } from "@/components/page-hero";
import { UserPlusIcon } from "@/components/icons";
import { GYM_NAMES, type GymName } from "@/lib/gym";

const inputClass =
  "w-full rounded-lg border border-card-light-border bg-white px-4 py-3 text-base text-card-light-foreground placeholder:text-card-light-muted focus:border-card-light-foreground focus:outline-none";
const buttonClass =
  "w-full rounded-lg bg-card-light-foreground px-4 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50";

function isGymName(value: string): value is GymName {
  return (GYM_NAMES as readonly string[]).includes(value);
}

// useSearchParams needs a Suspense boundary (Next's own requirement), so
// the actual form lives here and the default export below just wraps it.
function SignupForm() {
  const searchParams = useSearchParams();
  const gymParam = searchParams.get("gym");
  // A gym-specific signup link (e.g. from a QR code or that gym's own ad
  // campaign) pre-selects the field so the member doesn't have to know
  // their gym's exact name among all 10 — still fully editable, just a
  // sensible default rather than a lock.
  const initialGym = gymParam && isGymName(gymParam) ? gymParam : "";

  // Separate first/last fields (2026-12-06): a single autoComplete="name"
  // box came back as "Carl Carl Simpson" on a phone signup, most likely
  // autofill adding to the box instead of replacing it. Given-name /
  // family-name fields each take one part. Still sent as one `name`.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [gym, setGym] = useState<GymName | "">(initialGym);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [continuing, setContinuing] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!gym) {
      setError("Please select your gym.");
      return;
    }
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: `${firstName.trim()} ${lastName.trim()}`.trim(), email, password, gym, marketingConsent }),
      });
      const body = await res.json();
      if (body.status === "ok") {
        setMessage(
          body.message ?? "Check your email — we've sent a confirmation link, or a sign-in link if you already have an account."
        );
      } else {
        setError(body.message ?? "Something went wrong.");
      }
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  // After tapping the email link (which opens in Gmail/Safari, not the
  // app — see auth/callback), the member comes back here. Signs them in
  // with what they just typed, so they don't have to find Sign in and
  // re-enter it all. Until the email is confirmed this just fails with the
  // login route's "confirm your email first" message.
  async function handleContinue() {
    setError(null);
    setContinuing(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await res.json();
      if (body.status === "ok") {
        // Full reload, same reason as login/page.tsx.
        window.location.href = "/";
        return;
      }
      setError(body.message ?? "Something went wrong. Try again.");
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setContinuing(false);
    }
  }

  return (
    <main className="flex min-h-full flex-1 flex-col">
      <PageHero title="Create an account" subtitle="My Fit Pod" icon={UserPlusIcon} />
      <div className="flex-1 px-6 pb-10 pt-8">
        <div className="mx-auto w-full max-w-md card-light p-6">
          {message ? (
            <div className="space-y-5">
              <p className="text-sm text-success">{message}</p>
              <p className="text-sm text-card-light-muted">
                Tap the link in the email, then come back here.
              </p>
              {error && <p className="text-sm text-danger">{error}</p>}
              <button type="button" onClick={handleContinue} disabled={continuing} className={buttonClass}>
                {continuing ? "Signing in..." : "I've confirmed my email — continue"}
              </button>
            </div>
          ) : (
            <form className="space-y-5" onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="first-name" className="mb-1.5 block text-sm text-card-light-muted">
                    First name
                  </label>
                  <input
                    id="first-name"
                    type="text"
                    autoComplete="given-name"
                    required
                    maxLength={50}
                    className={inputClass}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="last-name" className="mb-1.5 block text-sm text-card-light-muted">
                    Last name
                  </label>
                  <input
                    id="last-name"
                    type="text"
                    autoComplete="family-name"
                    required
                    maxLength={49}
                    className={inputClass}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="gym" className="mb-1.5 block text-sm text-card-light-muted">
                  Your gym
                </label>
                <select
                  id="gym"
                  required
                  className={inputClass}
                  value={gym}
                  onChange={(e) => setGym(e.target.value as GymName)}
                >
                  <option value="" disabled>
                    Select your gym
                  </option>
                  {GYM_NAMES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm text-card-light-muted">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  className={inputClass}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <PasswordInput
                id="password"
                label="Password"
                autoComplete="new-password"
                value={password}
                onChange={setPassword}
                hint="At least 8 characters, with an uppercase letter, lowercase letter, and a number."
              />
              {/* Unticked by default — marketing only. Booking confirmations,
                  receipts and password emails are sent either way. */}
              <label className="flex items-start gap-3 text-sm text-card-light-muted">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-card-light-foreground"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                />
                <span>
                  Email me tips and offers from {gym ? `My Fit Pod ${gym}` : "My Fit Pod"}. Unsubscribe any time.
                </span>
              </label>
              {error && <p className="text-sm text-danger">{error}</p>}
              <button type="submit" disabled={loading} className={buttonClass}>
                {loading ? "Creating account..." : "Create account"}
              </button>
            </form>
          )}
          <p className="mt-6 text-sm text-card-light-muted">
            Already have an account?{" "}
            <Link href="/login" className="text-card-light-foreground hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
