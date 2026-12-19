# ROADMAP archive 83

Split out of ROADMAP.md on 2026-12-17 to keep it under the ~15,000-character import limit. Finished and stable: early access at opening-soon gyms (2026-12-08), Recovery Room waiver wording and the unlock welcome screen (2026-12-12), and the signup lookup past 1000 users (2026-12-13).

## Early access at an opening-soon gym — 2026-12-08

podHQ `0113` adds `members.early_access` (staff toggle on the podHQ member profile). `isBookingBlockedForMember()` in `src/lib/gym.ts` (tested) now gates `/api/bookings`, `/api/waitlist` and the Book page's "opens soon" card, so a flagged member can book/waitlist at a gym in `OPENING_SOON_GYMS` (first use: Sahir testing Croydon booking + doors). Purchases still use `paymentsBlockedForGym`. tsc/vitest (243) clean; not click-tested (no Croydon members yet), first real test is Sahir's.

## Recovery Room waiver wording — 2026-12-12

A sauna / infrared sauna / cold plunge / ice bath paragraph (drafted 2026-10-27 for Hove's Recovery Room, worded "where a facility includes" so it's harmless elsewhere) added to `waiver-terms.ts` (shown on the access waiver form) and clause 18 of `terms-and-conditions.ts`. Carl confirmed it's in line with the gym's insurance. No re-acceptance by existing members (no waiver versioning; the terms already say continued use = acceptance).

## Unlock welcome screen + voice — 2026-12-12

After a door really unlocks, a full-screen welcome (`unlock-welcome.tsx`: padlock animation, "Welcome, {first name}", "Have a good workout") plays a pre-recorded AI voice clip (chime removed same day, Carl disliked it) (`public/sounds/unlock-welcome.mp3`; device speech was too robotic), then moves on to the workout as before (auto after 4s, or tap). Sound is primed in the tap handler because the unlock request outlasts the browser's gesture window (`src/lib/unlock-sound.ts`, all failures silent). Wired into the Home card, Bookings and the two-door buttons (shown on the first door only). `.mp3` added to `proxy.ts`'s matcher exclusions so signed-out requests aren't redirected. `firstName()` in `src/lib/names.ts` (tested). Carl heard it on desktop; first live Hove unlock on his phone worked (after the PDK group fix). Two-door "Unlocked" note now clears after 5s (it stayed on screen after the splash).

**2026-12-12 (later) — Hove PDK groups + Access flow.** Hove unlocks failed because its PDK has no "Booking Access" group (only Gym Access / Recovery Access); `api/unlock` now sends the room's `provider_config.accessGroup` to podHQ (podHq `0114`, its history #78). Access questionnaire "went round in circles": `/access` now skips to the first unfinished step, carries `?next=` back to Home/Bookings, and finishes with a full page load so the 30s client cache can't show "Complete Access" again (`src/lib/access-flow.ts`, tested). Not click-tested.

## Signup lookup past 1000 users + refund window — 2026-12-13

Signup's existing-account check and `/api/account/delete-request` used `listUsers({ perPage: 1000 })`, so they only saw the first 1000 users in the shared project. Now `findAuthUserIdByEmail()` (`src/lib/auth/find-auth-user.ts`, tested) calls podHq's `0116` RPC. podHq `0115` restores the 3-hour refund cut-off the UI already promised. vitest 257. Full audit: podHq history #80.

**2026-12-13 (later) — unlock timings + waitlist cron.** `/api/unlock` stores per-step ms (incl. the phone's GPS time via the new shared `src/lib/unlock-location.ts`, and podHQ's PDK steps) in `pod_access_events.timings_ms` (podHq `0117`, its history #81). Waitlist expiry cron now every 5 minutes (Pro plan), skipping past slots.

## Shop navigation, Stripe return gym, Android 1.0.9 — 2026-12-17

Carl at Croydon: no way back from Credit Packs, and back from Stripe landed on Aylesbury Berryfields. Cause: Android 1.0.9 never had `allowNavigation` synced (`cap sync` not re-run since 2026-10-13), so Checkout opens in Chrome with no session; cancel_url omitted the home gym, and the signed-out page defaulted to `GYM_NAMES[0]`. Fixes: cancel_urls always carry the gym; guests get "Choose your gym", remembered in a `guest_gym` cookie (`lib/guest-gym*.ts`); `ShopBackLink` at the top of buy-credits/buy-membership/gift-voucher, BottomNav on their signed-in versions (Shop highlighted). Android 1.0.9 (versionCode 10) synced, signed by Carl, submitted to Play. Verified locally signed out; signed-in pages not seen by me.

## Fitbit sign-in the standard app way, Android 1.1.0 — 2026-12-17

Carl's Fitbit connect still failed ("page does not exist", then "That link has expired"), and neither of his accounts had any wearable connection stored. The in-app flow threw the member out to full Chrome with no way back. Rebuilt the standard way: `@capacitor/browser` opens Google's sign-in in an in-app panel (Custom Tab / Safari view), `/api/wearables/fitbit/connect?app=1` returns the address as JSON, the signed state now records `app`/`web` and lasts 30 min (`oauth-state.ts`, tested), and the callback sends app sign-ins back with `myfitpod://health?fitbit=...` (auto + "Return to My Fit Pod" button), handled by `NativeLinkHandler` (`@capacitor/app`, root layout; `lib/native-links.ts`, tested). Scheme registered in `AndroidManifest.xml` and `Info.plist`. Health page shows the result. Refused callbacks now log which check failed. Installs without the new plugins (1.0.9 and older) fall back to the old flow. Android 1.1.0 (versionCode 11), `cap sync` run, debug build compiles. Note: `podhq-client.vercel.app` is gone (DEPLOYMENT_NOT_FOUND); live is `www.myfitpod.app`. **Not verified:** the flow on a real phone (needs 1.1.0 installed), iOS build.
