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
`ROADMAP-ARCHIVE.md` through `ROADMAP-ARCHIVE-83.md`, covering the pilot
mechanism proof (2026-08-05) through PDK auto-link (2026-09-23) plus the
Apple account-deletion link (2026-10-01) Play Store launch (2026-10-03) and Hove two-door unlock (2026-10-04), lead nurture (2026-10-04) and the Apple resubmission round (2026-10-13) and the locked-out test member fix (2026-10-16) and the Apple guest-browsing fix (2026-11-12) and the Hove booking-length access fix (2026-10-13) and the Gift Voucher revert (2026-11-14) and the iPhone status-bar icon (2026-12-07) and the early-December fixes (early access, waiver, unlock welcome, signup lookup, 2026-12-08 to 12-13) —
all split out to keep this file within Claude Code's ~15,000-character
`@`-import limit. Archives aren't always the strictly oldest material —
the split point is "what's finished and stable" as much as "what's
oldest" (see each archive's own header note for examples).
Reference-only, not auto-loaded. Active
content here starts at "Planned (not built): Wellhub" (2026-09-25). If
this file grows too large again, split it the same way: move the most
clearly finished section into `ROADMAP-ARCHIVE-83.md`, update this
paragraph.

## Planned (not built): Wellhub check-in enforcement, Facebook ads sync — 2026-09-25

**Wellhub.** Problem (Carl): Wellhub members use the gyms without checking in on Wellhub, so those visits go unpaid. We're already Wellhub partners; nothing validates check-ins today. Plan: Wellhub members sign up here and link their Wellhub ID (one account per ID), book pods normally without credits, and **Unlock validates their Wellhub check-in via Wellhub's Access Control API before opening the door** — no check-in, no entry. Each gym has its own Wellhub agreement and rate, so each owner enters their own Auth Token + Wellhub gym ID on a new encrypted card on podHQ `/setup` (same pattern as `gym_resend_config`). A new Wellhub account can hold only one upcoming booking until its first validated visit. Owners get a log of validated/refused visits to check against Wellhub payouts. **For this to work, Wellhub members' standing Kisi/PDK access must be removed** at each gym, or they bypass the app. Open: a fixed credit cap vs. uncapped (Carl floated 10 credits; recommendation is uncapped, since Wellhub's plan already limits visits). **Blocked on**: Wellhub's Access Control API docs (check-in-first rules, pre-visit ID lookup, whether the name is returned) and per-gym tokens + sandbox. Carl is emailing his Wellhub account manager (draft agreed in-session). Next useful step: measure the unpaid visits by comparing Wellhub members' door entries (podHQ `door_entries`, back to 2023) against Wellhub portal check-ins — needs a list of who's on Wellhub.

**Facebook ads — parked.** Replace campaign CSV downloads with Meta's Marketing API (free). Franchisees run their own ad accounts, so the agreed design is a "Connect Facebook" button on podHQ `/setup` (Facebook Login for Business, non-expiring token), not pasted keys. Needs Meta business verification + App Review on Carl's side first.

**Also this session (podHQ, see its `ROADMAP_HISTORY.md` #68):** Kisi + PDK door entries cached monthly into `door_entries` (backfilled to each site's install date, Aylesbury Jan 2023), `/door-traffic` page, and an anon-callable `delete_member_cascade` locked down (`0104`). Step 2 there is turning door entries into `attendance` rows to replace GymFlow's CSV for door-connected gyms.

## Pod Coach trial onboarding + track any workout + calisthenics — 2026-12-13

**Trial onboarding:** starting the trial shows a 5-card Premium walkthrough (`premium-walkthrough.tsx`), then "Personalise it" (full form) or "Just the essentials" (goal, experience, injuries, sessions/week, consent; body stats later for nutrition targets). Back from question 1 returns to the setup choice.

**Track any workout:** `/workout/start` ("At My Fit Pod" → booking, "Somewhere else" → kit picker incl. home-only "Bench, box or sturdy step"). Elsewhere sessions have no booking (`location='elsewhere'`), use strict kit (empty = bodyweight; no bench = 28 `NEEDS_BENCH_KEYS` excluded), their own home A/B/C (`workout_templates.track`), resume within 12h, and live at `/workout/session/[id]`. Home warm-up swaps bike/treadmill for march/jog. podHq `0118` (applied live).

**Calisthenics:** 48 exercises in ladders (`calisthenics-catalog.ts`) + Dumbbell Floor Press/Bent-Over Row (`new-exercises.ts`), all tips approved by Carl. Bodyweight double progression (`bodyweight-progression.ts`): reps 8-15 (5-10 strength), holds 20-60s; level-up/step-down suggestions; entry rung by experience. Bodyweight sets log reps only, holds log seconds; history shows "8, 8, 8 reps". Service worker skipped in dev (stale chunks).

**Photos (same day):** 22 of the 50 got public-domain start/end photos from yuhonas/free-exercise-db (`public/exercises/<key>/`, only same-movement matches; mapping in commit message). The other 28 show "No photo yet" until a video, YouTube ID or photo is added.

**Verified** locally (webpack dev server; Turbopack failed on low memory): both onboarding Back paths + essentials submit, dumbbell/bench/no-bench/bodyweight home sessions, swap, logging, focus day, separate rotations. vitest 291. **Not yet:** a booked pod workout clicked through; Today's Mission doesn't count home sessions; no saved workouts; trial messages (step 3), PAYG add-on (step 4).

**2026-12-13 (later) — muscle diagrams + exercise levels.** The 28 exercises with no video/photo show a front/back body diagram (`react-body-highlighter` 2.0.5, `exercise-muscles.ts`). `MIN_LEVEL_BY_KEY` (exercise-catalog.ts) holds 36 exercises back from lower levels (free-weight barbell lifts, kettlebell swings/cleans, jumping/hanging moves → intermediate; KB clean-and-press → advanced), because the gyms are unmanned; applied to generation, focus days, swaps and pickers via `getLevelExcludedKeys`. A saved plan containing an above-level move is rebuilt once. Carl delegated the level calls. Gap: swap lists can still offer harder calisthenics rungs (ladders are exempt so earned level-ups work).

**2026-12-13 (later) — choose harder exercises (`0119`).** Carl: no auto-graduation (a member may not have been consistent), but members choose harder work themselves. `MIN_LEVEL_BY_KEY` is now grouped into 5 `HARDER_CATEGORIES` (barbell, dumbbell/cable, kettlebell, jumping, hanging/advanced core). Beginners get a "Harder exercises" card on /coach/profile (`coach_profiles.unlocked_exercise_categories`, saving rebuilds both A/B/C sets); a one-off "Harder workout" in Change today's workout, "Include harder exercises" on Focus day and on Start workout (`workout_sessions.harder`, off-plan like a focus day, swap list matches). Unlocks intermediate moves only; the 2 KB clean-and-press stay advanced. Harder sessions swap up to half their picks for levelled moves in the same muscle group (`preferHarderMoves`). Click-tested locally on the test account (restored to Intermediate after).

**2026-12-13 (later) — trial messages + first-month offer (step 3).** Daily cron `/api/notifications/trial-messages` (10:00 UTC, CRON_SECRET, in proxy.ts public list) sends email + push per `trial-schedule.ts` windows: setup nudge (1-7 days after Start, unfinished), day 4 check-in, 2 days left, trial ended (up to 2 days after). Welcome sent inline when the trial starts (coach-profile route); cron retries within a day. Dedup by `notification_log` (event_type per member); members with an active membership skipped. Offer (`trial-offer.ts`): 20% off the first payment only, automatic within 7 days of the trial ending, never had a membership; Stripe coupon `pod-coach-trial-20-first-month` (duration once) created on each gym's Stripe account on first use; a promo code replaces it. The offer line in the ended email/push goes only to `marketing_consent_at` members (Carl); /buy-membership shows the banner to every eligible member. Revenue uses `invoice.amount_paid`, so discounted months record correctly. Day 13 = Carl's Brevo automation on TRIAL_STATUS/TRIAL_ENDS (consented contacts). Verified: tests (schedule, offer window), email previews, banner (forced locally), cron 401. Trial-ended email received live 12-13 (member 149). Refresh Vercel's Cron Jobs page after a deploy before pressing Run. Not verified: welcome, setup nudge, day 4, 2 days left live; a checkout with the coupon.

**2026-12-14 — trial invites + no trial before a gym opens.** Signups who never tap Start get a "trial is waiting" email + push 1-3 days after signup, one reminder days 5-10 (confirmed emails, not opening-soon gyms). Opening-soon gyms hide the trial banner; `/api/member/start-trial` refuses unless early access. Verified live on member 149: banner hidden/shown, invite + reminder received, none at Croydon, Start works at Hove. Idea: Croydon launch-day trial email. Home Community card copy punched up. New `/getting-started` after setup (steps, first workout, home/chat); Training shows workouts higher when unbooked. Local check; redirect not clicked.

## Wearables: step counts, watch picker, Google Health API — 2026-12-15

Carl's Health page showed ~7k steps against his Fitbit's ~20k. Causes found in order: (1) the plugin's 'day' bucket is 24h from the start time, so stored days mixed two days (now local midnight, local date keys); (2) Google Health had every Health Connect permission off, so only the phone's own count reached Health Connect; (3) Health Connect's total follows its priority list, which Carl's phone wouldn't reorder, so sync now uses the biggest single app per day, overlapping records counted once (it briefly showed 23,080 vs 20,566 before that). Health page: "What do you wear?" picker with brand steps (`wearable-setup-steps.ts`, from help pages, untested on real watches), Android sharing check + "Steps look low?" button, "Where your steps come from" per-app box, Refresh re-pulls 14 days. Fitbit/Pixel Watch now connect through the Google Health API: the in-app OAuth never worked (sign-in opens in Chrome without the app session or state cookie), so state is HMAC-signed with the member id (`oauth-state.ts`, tested) and the callback is public. Google Health scopes are restricted: unverified = warning + 100-user cap (or test users only in Testing). Not verified: Carl connecting via the API (12-16), any brand flow on a real device. Also fixed: "Intermediate" cut off on /coach/profile. Rewards WIP still uncommitted.

## Rewards visit card — 2026-12-17

Replaces the 12-14 points design (never deployed), after Carl's change of plan on 12-15: **every 10 visits adds a free session credit automatically, then the card starts again**; no points, streaks or challenge payouts (challenges stay leaderboard-only). A visit is a London day with a successful unlock (pod or recovery), counted from 2026-12-15. Cron `/api/rewards/award` (every 10 min, CRON_SECRET, 3-day lookback) writes `points_ledger` visit rows, then calls podHq's `grant_visit_rewards` RPC (`0120` + `0124`, both applied live), which adds a `visit_reward` pod credit per 10 visits under a per-member lock, plus a push. The credit is a normal pod credit (Carl: same rules as a bought one, so PAYG members can use it at any gym; `create_booking` untouched). Staff logins, `rewards_excluded` members and opted-out gyms don't collect visits. Stamp card on Home and `/rewards` (`lib/rewards/visit-card.ts`, tested). Verified locally: page + Home card for member 166, staff account (149) correctly shows "not available" and no Home card. vitest 321. **2026-12-19:** live counting confirmed by Carl's SQL (2 visits, both matching a booking and an unlock in its window, 0 mismatches). The card moved from low on Home into the header (`RewardsHeader`). Only the booked room's door counts now, not the main door alone (`unlockCountsAsVisit`). **Not verified:** a free credit + push at visit 10, the header on a signed-in Home.

## Per-device sign-out, Croydon sales — 2026-12-18

Logout is now `scope: "local"`. Webhook records live Connect sales for `APP_ONLY_GYMS` (podHq history #89).

## App lock, Android 1.2.0 — 2026-12-19

Optional lock, off by default (Profile > Security, shown only in app builds with the plugin): the phone's own face, fingerprint or PIN on a fresh open and after 5 minutes away (Carl: keep 5). `@aparajita/capacitor-biometric-auth`; we never see the PIN. `AppLockGate` in the root layout covers signed-in pages from the server's HTML when the httpOnly `mfp-app-lock` cookie is set (`/api/app-lock`, per phone, nothing in the DB). "Sign out instead" turns the lock off. Timing rules in `lib/app-lock/state.ts`, tested. `MainActivity` now saves cookies on pause: closing the app within ~30s of a change lost them. iOS has `NSFaceIDUsageDescription`. Verified on the emulator: PIN, fingerprint, wrong PIN/finger, cancel, relock, sign-out. vitest 334. **Not verified:** the Profile switch signed in, a real phone, iPhone.

## Fitbit hidden from members — 2026-12-19

Google hasn't verified the app, so its sign-in page shows a warning. Carl: hide Fitbit, keep it for him. `canConnectFitbit` (podHQ admin logins) gates the button, the picker and `/api/wearables/fitbit/connect`; existing connections keep syncing. Trial banner and recovery card no longer mention Fitbit. To reopen, return true there. **Not verified** signed in.

## Update banner + Android update push, Android 1.3.0 — 2026-12-19

Home's `AppUpdateBanner` (apps only): iPhone compares with Apple's public listing; Android 1.3.0+ asks Google Play (`@capawesome/capacitor-app-update`); older Android compares with the last version announced in podHQ Admin. Push: Admin queues `app_update_notices` (`0126`), cron `/api/notifications/app-update` sends once per version, Android only. **iPhone has no push** (needs APNs, Firebase, a new build). Bump iOS `MARKETING_VERSION` (still 1.0) next build. **Not verified:** on a phone; a real send. Codemagic `android-play` uploads a draft to Play; not run yet.

## 2026-12-19

PT packs (`trainer_only`) only for `is_trainer` members (podHq #95). Croydon auto-opens 21 Dec; Home app-lock question (#96).
