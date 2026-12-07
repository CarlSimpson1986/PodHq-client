# PodHQ Client — Roadmap Archive 77

Reference-only, not auto-loaded. Split out of `ROADMAP.md` 2026-12-07 to
keep it within Claude Code's ~15,000-character `@`-import limit. Covers
the lead-nurture consent box + Brevo sync (2026-10-04) and the Apple
resubmission round (2026-10-13), both finished.

## Lead nurture: consent box + Brevo sync — 2026-10-04

Signup has an unticked-by-default "Email me tips and offers from My Fit Pod <gym>" box → `members.marketing_consent_at` (podHq `0106`). On a confirmed email-link sign-in, `syncConsentedLeadToBrevo` (`src/lib/leads/brevo-lead.ts`) adds a consenting, never-purchased member to their gym's Brevo list via podHQ's internal `/api/brevo/lead` (Brevo keys stay in podHQ; same `PODHQ_BASE_URL`/`PDK_PROXY_SECRET` as the PDK proxy). The Stripe webhook's fresh-insert gates call `markFirstPurchase` — first real purchase (pack, membership, gift voucher; not staff comps) sets `first_purchase_at` and removes them from the list, which ends the Brevo workflow. Service emails unaffected. No backfill. Not yet verified live. Full write-up: podHq `ROADMAP_HISTORY.md` #70.


## Apple resubmission: signup email link, Checkout in-app, iOS builds 12–13 — 2026-10-13

Recording Apple's 2.1 walkthrough on an iPhone turned up three bugs. (1) The signup confirmation link (PKCE `?code=`) only works on the device that signed up, but from the app it opens in Gmail/Safari, so it always said "Link expired". The Supabase **Confirm signup** template now links to `/auth/confirm?token_hash=…&type=email` (Carl changed it by hand; Magic Link left alone because podHQ staff use it). `/api/auth/confirm-email` runs `verifyOtp`, syncs the Brevo lead, signs out, and the page goes to `/login?confirmed=1` ("Email confirmed. Sign in to get started."). Old `?code=` links that can't be exchanged go to the same place. (2) The signup "Check your email" screen has an "I've confirmed my email — continue" button, and an unconfirmed login says "Please confirm your email first" instead of "Invalid email or password". (3) Stripe Checkout went to Safari (Capacitor blocks other hosts), so Checkout's X landed on our site with no session and looked like a logout. Fixed with `allowNavigation: ['checkout.stripe.com']` (`168046e`), which needs native builds: **iOS build 13 done (Codemagic); Android not rebuilt yet.** Also: the decorative `PageHero` icon is dropped where it isn't a link, and the delete-account copy says 7 days. Verified live with bogus tokens/codes. A real token_hash confirmation hasn't been seen end to end yet, and Checkout in-app needs checking on build 13. Apple: the new recording (sign-up → email → sign in → Book/Shop → Delete account) was being submitted with build 13 at session end. Demo account member 153 topped up (+10 pod, +5 recovery).
