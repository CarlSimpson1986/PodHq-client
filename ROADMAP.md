# PodHQ Client — Pod Booking & Kisi Unlock

Staged build order, same philosophy as `../podHq`'s ROADMAP.md: guide the
user through each stage step by step, ask before proceeding on anything
that could go multiple ways, confirm each stage works before moving to the
next. Don't jump ahead to a later stage unprompted.

Sibling project to `../podHq` (the admin/owner analytics app) — this is the
member-facing PWA: book a pod session, unlock the door via Kisi. Reuses
podHq's Supabase project (same `SUPABASE_URL`/keys) and its dark/gold
Tailwind theme, but is a fully separate Next.js app with its own repo and
deploy. Started as an Aylesbury Berryfields-only pilot (decided
2026-08-06); ended that scope 2026-08-16 with the multi-gym signup
dropdown — see the archive below for the pilot-era stage detail.

**Older history has been split into numbered archive files** —
`ROADMAP-ARCHIVE.md` through `ROADMAP-ARCHIVE-77.md`, covering the pilot
mechanism proof (2026-08-05) through PDK auto-link (2026-09-23) plus the
Apple account-deletion link (2026-10-01) Play Store launch (2026-10-03) and Hove two-door unlock (2026-10-04), lead nurture (2026-10-04) and the Apple resubmission round (2026-10-13) —
all split out to keep this file within Claude Code's ~15,000-character
`@`-import limit. Archives aren't always the strictly oldest material —
the split point is "what's finished and stable" as much as "what's
oldest" (see each archive's own header note for examples).
Reference-only, not auto-loaded by CLAUDE.md; check them for full build
history, or `git log` on this file for exact split points. Active
content here starts at "Planned (not built): Wellhub" (2026-09-25). If
this file grows too large again, split it the same way: move the most
clearly finished section into `ROADMAP-ARCHIVE-78.md`, update this
paragraph.

## Planned (not built): Wellhub check-in enforcement, Facebook ads sync — 2026-09-25

**Wellhub.** Problem (Carl): Wellhub members use the gyms without checking in on Wellhub, so those visits go unpaid. We're already Wellhub partners; nothing validates check-ins today. Plan: Wellhub members sign up here and link their Wellhub ID (one account per ID), book pods normally without credits, and **Unlock validates their Wellhub check-in via Wellhub's Access Control API before opening the door** — no check-in, no entry. Each gym has its own Wellhub agreement and rate, so each owner enters their own Auth Token + Wellhub gym ID on a new encrypted card on podHQ `/setup` (same pattern as `gym_resend_config`). A new Wellhub account can hold only one upcoming booking until its first validated visit. Owners get a log of validated/refused visits to check against Wellhub payouts. **For this to work, Wellhub members' standing Kisi/PDK access must be removed** at each gym, or they bypass the app. Open: a fixed credit cap vs. uncapped (Carl floated 10 credits; recommendation is uncapped, since Wellhub's plan already limits visits). **Blocked on**: Wellhub's Access Control API docs (check-in-first rules, pre-visit ID lookup, whether the name is returned) and per-gym tokens + sandbox. Carl is emailing his Wellhub account manager (draft agreed in-session). Next useful step: measure the unpaid visits by comparing Wellhub members' door entries (podHQ `door_entries`, back to 2023) against Wellhub portal check-ins — needs a list of who's on Wellhub.

**Facebook ads — parked.** Replace campaign CSV downloads with Meta's Marketing API (free). Franchisees run their own ad accounts, so the agreed design is a "Connect Facebook" button on podHQ `/setup` (Facebook Login for Business, non-expiring token), not pasted keys. Needs Meta business verification + App Review on Carl's side first.

**Also this session (podHQ, see its `ROADMAP_HISTORY.md` #68):** Kisi + PDK door entries cached monthly into `door_entries` (backfilled to each site's install date, Aylesbury Jan 2023), `/door-traffic` page, and an anon-callable `delete_member_cascade` locked down (`0104`). Step 2 there is turning door entries into `attendance` rows to replace GymFlow's CSV for door-connected gyms.

## Hove unlock fix: booking-length PDK access — 2026-10-13

Hove unlocks all failed on 8 Oct with `PDK group "Booking Access" not found`, because Hove's PDK system ("Brighton") had no such group. Carl created it. `api/unlock/route.ts` now sends `accessUntil` (the end of the unlock window) to podHQ, which at Hove removes the member from the group once that time passes (podHq `0107`, 5-minute cron). Fairford Leys is unchanged (GymFlow manages its group). Full detail in podHq's `ROADMAP_HISTORY.md` #71. 10-15: PDK rule added (06:00–22:00); unlock window now never opens before `open_hour` (`unlock-window.ts`, 226 tests). **Outstanding:** a live test at Hove.

## Locked-out test member: reset links didn't clear the lock — 2026-10-16

Test member 155 (Tom, Hove) got into the app via "Forgot password" without setting a password, and stayed locked. `auth_events`: a password saved 8 Oct 13:59 (`password_reset_completed`); every password sign-in since has failed (10 across 15–16 Oct → `account_locked` 11:53); three reset links used, none saved a password. Ruled out (Carl's SQL on `auth.users`): email typed differently, no password, duplicate account. **Why the 8 Oct password never matched is unproven** — likely an iPhone-suggested strong password or an old saved one; Carl says it wasn't wrong. Three changes: (1) `complete-callback` logs `login_success` (detail `email link`) for the user the link signed in, so any email link clears a hard lock — before, only saving a password did, and there's no admin unlock. (2) Locked message says use "Forgot password?" instead of "Contact support". (3) `/reset-password` boxes start as plain text (`PasswordInput initiallyVisible`), so iOS doesn't offer a random strong password. **Verified on local dev** (Dev Test Member 151, Chrome): boxes render `type=text`; saved a new password → `/book`; signed out; signed in with it → `/`. tsc/eslint/vitest 226 clean. **Not verified:** (1) end to end — needs a real reset link (151's inbox is fake); check via `auth_events` for a `login_success` / `email link` row after Tom's next reset.

## Apple 5.1.1(v): browse products without an account — 2026-11-12

Apple rejected build 13 (reviewed 12 Nov): the app required registering before browsing products. `/shop`, `/buy-membership` and `/buy-credits` are now in `proxy.ts`'s `PUBLIC_PATHS`; signed out, they show a gym picker (`guest-gym-picker.tsx`, default `GYM_NAMES[0]`) and that gym's real prices, with "Sign in to buy" in place of Buy/Subscribe (`guest` prop on both list components; no promo box, voucher redemption or booking link). Gift Voucher is hidden from the guest Shop (a purchase form). Guest Memberships/Credit Packs pages have a "Back to shop" link (no native back button). Checkout APIs stay gated. Sign-in page links "Browse memberships and credit packs". No native rebuild needed (app loads myfitpod.app). Verified: logged-out fetches (pages 200, `/gift-voucher`, `/book`, `/api/checkout` → `/login`), member pages unchanged in Chrome, and Carl clicked through the guest flow on his phone against a local production build. tsc/eslint/vitest 226 clean. **Outstanding:** reply to Apple and resubmit build 13.

## Revert + signed-out Gift Voucher — 2026-11-14

`e93c17b` (code-review fixes) reverted by `1c23409` while the App Store review account failed to sign in — it still failed with the revert live, so the code wasn't the cause (App Store Connect password didn't match; Carl reset it via `reset-appstore-review-password.mjs` + a manual `password_reset_completed` row, then signed in). Re-apply `e93c17b` after Apple's review, on Carl's go-ahead. Apple's 12 Nov 5.1.1(v) screenshot showed the signed-in Shop with three products, so `/gift-voucher` is now public too (exact path in `PUBLIC_PATHS`; `/gift-voucher/success` and `/api/checkout-voucher` stay gated): the guest Shop lists all three, and `BuyVoucherForm guest` keeps the amount picker but swaps "Go to Checkout" for "Sign in to buy". Verified on local dev: signed-out fetches (shop/gift-voucher 200, success → /login), guest voucher page renders with Sign in to buy → /login, member voucher page still has Go to Checkout and the picker works (£100 → 10 credits). tsc/eslint clean. Premium tab checked: personal coaching, no price list — account-based, left gated.

## Community: challenges + leaderboard hub — 2026-12-05

Phase 1 of the challenges/rewards/community plan (scoping doc in Claude Docs, "My Fit Pod — Challenges, Rewards & Community: Scoping"). Official "most sessions" challenges are created in podHQ `/challenges`; tables `challenges` + `challenge_participants` (podHQ `0109`, applied live). Members see network-wide + home-gym challenges, join/leave, and get a progress bar + standings ("First L.", joining = consent). **Progress = successful `pod_access_events` unlocks, max one per UK day**, counted at read time (`src/lib/challenges.ts`, pure scoring + tie-break in `challenge-scoring.ts`, tested). New `/community` page (Challenges | Leaderboard tabs, `?tab=`), one centred Community card with live lines replaces the Challenges/Leaderboard cards on Home and `/dashboard` (tour anchors kept, wording updated); Profile has one Community row. `/challenges`, `/challenges/[id]`, `/leaderboard` still work. Verified in local dev: create (podHQ) → list → join → progress/standings → leave. **Not verified:** real progress ticking after an unlock, podHQ Edit/End now, owner-scoped view. podHq's unapplied `0101` (`members.unlimited_access`) was deleted; staff use a normal account with credits. Next: Phase 2 friend challenges, Phase 3 points, Phase 4 challenge feeds.

## Croydon "opening soon" mode — 2026-12-05

Croydon added to `GYM_NAMES` so members can sign up now (socials), with no launch date set. `OPENING_SOON_GYMS` in `src/lib/gym.ts`: such a gym's `/book` shows an "opens soon" card instead of slots, and `/api/bookings` + `/api/waitlist` refuse it. **Pre-sales allowed, but only via the gym's own Stripe**: `paymentsBlockedForGym()` (stripe-config.ts) is checked at the top of all three checkout routes, before any promo code is claimed; `getGymStripeContext()` also refuses the platform-account fallback for an opening-soon gym (backstop). Rooms in podHQ `0110` (Gym Pod 60 min, Recovery Suite 45 min booked as 60-min slots, 6-22). `GYM_SIGNUP_LINKS.md` was pointing at the dead `podhq-client.vercel.app` (404) — all links moved to `www.myfitpod.app`. **Opening day:** remove Croydon from `OPENING_SOON_GYMS`, push. Pending: Sahir's Stripe Connect. (Catalog done 12-05. **PDK doors + GPS live 12-07**, podHq `0112` / its history #76: all three doors opened through the PDK unlock path; unlock now needs the member within 300 m.)

**2026-12-06 — thank-you email for opening-soon signups.** `sendOpeningSoonWelcome()` (`src/lib/notifications/opening-soon-welcome.ts`) runs in the same first-confirmed-sign-in hooks as the Brevo lead sync (confirm-email, complete-callback). Every confirmed signup at an `OPENING_SOON_GYMS` gym, consent or not (Carl's call; plain account message, no offer). Croydon has no own Resend, so it goes via the shared fallback (Aylesbury's account). Once-only via a `notification_log` "sent" check (event `opening_soon_welcome`), no schema change. Copy promises an email when booking opens: **send one on opening day**. Still open: Brevo `no_config` is treated as synced, so Croydon consenting leads never reach Brevo even after it's connected. Verified live same day (Carl's Croydon test account; Zoho filed both the Supabase confirm and the thank-you under Notifications). Also fixed: the guided tour stopped at Book step 2 for an opening-soon gym because `#tour-book-slots` (slot list) isn't rendered there; the "opens soon" card now carries that id plus `data-opening-soon`, and `TourRunner` swaps in the step's `openingSoonPopover`. Signup's single Name box replaced by First/Last name (`given-name`/`family-name` autofill) after a phone signup saved "Carl Carl Simpson" (cause not proven; nothing server-side alters the name, autofill appending is the likely source). Still sent to `/api/auth/signup` as one `name`. Home greeting now shows the first name only.

## Combo packs + per-item Founding Member price + Croydon catalog — 2026-12-05

podHQ `0111` (must be applied **before** this deploys: both apps select `catalog_items.founding_price_gbp`). Pricing rules now live in `src/lib/pricing.ts` (tested): Founding Member pays the item's `founding_price_gbp` if set (packs and memberships), else the old rule (20% off packs, none on memberships, so Hove is unchanged); subscriber 10% off network-eligible packs unchanged; promo code still wins from full price. Buy pages preview the same price. **Combo packs** (pack with `credits_secondary`): checkout + podHQ staff sell/saved-card send `creditsSecondary`/`creditTypeSecondary` metadata; webhook `grantSecondaryPurchaseCredit()` adds the second row (`<event>:secondary`), podHQ comp grants both. **Refund bug fixed**: `charge.refunded` used `.maybeSingle()` on the payment intent, which errored for any combo (two rows) so combo-membership refunds never landed; now reverses every row (`<event>`, `<event>:1`...). Croydon's 15 items seeded from Carl's list (bracket = founding price; PT/intro have founding = full price). Not verified live: a real combo purchase/refund.

## iPhone: Pod Assist / Pod Coach icon under the status bar — 2026-12-07

On iPhone the top-right Pod Assist bubble sat on the clock/battery: the iOS WebView runs under the status bar (no Capacitor `contentInset`) and the bubble was a flat `top-4`. Web-only fix, no App Store build: `viewportFit: "cover"` in `layout.tsx` (so WebKit reports `env(safe-area-inset-*)`) and both `pod-assist-bubble.tsx` and `pod-coach-bubble.tsx` now sit at `top-[calc(env(safe-area-inset-top)+1rem)]` (zero inset on Android/desktop, so unchanged there). Verified in local dev: `viewport-fit=cover` meta emitted and the calc rule compiled; tsc/eslint clean. **Not verified:** on a real iPhone. If page headers also crowd the status bar, the follow-up is safe-area top padding app-wide.

## Early access at an opening-soon gym — 2026-12-08

podHQ `0113` adds `members.early_access` (staff toggle on the podHQ member profile). `isBookingBlockedForMember()` in `src/lib/gym.ts` (tested) now gates `/api/bookings`, `/api/waitlist` and the Book page's "opens soon" card, so a flagged member can book/waitlist at a gym in `OPENING_SOON_GYMS` (first use: Sahir testing Croydon booking + doors). Purchases still use `paymentsBlockedForGym`. tsc/vitest (243) clean; not click-tested (no Croydon members yet), first real test is Sahir's.
