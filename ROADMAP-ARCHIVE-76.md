# PodHQ Client — Roadmap Archive 76

Reference-only, not auto-loaded. Split out of `ROADMAP.md` 2026-12-05 to
keep it within Claude Code's ~15,000-character `@`-import limit. Covers
the in-app account deletion link added for Apple review (2026-10-01) and the
Play Store launch fixes (2026-10-03) and the Hove two-door unlock (2026-10-04);
the App Store approved the app 2026-12-01, so this is finished.

## In-app account deletion link for Apple review — 2026-10-01

Apple re-rejected build 11 under 2.1 with only a generic "resubmit once adjustments are made" message, after Carl had already replied to the 2026-09-15 information request and resubmitted. Most likely cause (unconfirmed — Carl has asked Apple for specifics): their checklist requires the recording to show **account deletion**, and the app had no in-app path to it — `/delete-account` existed only as a public URL for Google Play. Added a "Delete account" link under Log Out on `/profile`, plus a "Back to profile" link on `/delete-account` (native shell has no browser back). Web-only, no native rebuild. Verified in local dev (Profile → Delete account → back); the request form itself wasn't submitted. **Outstanding:** wait for Apple's reply; then a fresh recording on the latest iOS (launch → sign up → login → paid flow → delete account), reply + Notes pointing at Profile → Delete account (and that PDK unlock is now live), resubmit.

## Play Store live; 10-day trial, video loading, splash screens — 2026-10-03

**My Fit Pod is live on Google Play** (Carl confirmed, after the 2026-09-17 icon-mismatch removal and resubmission).

- **Premium trial 7 → 10 days** — `TRIAL_LENGTH_DAYS` in `trial-state.ts`, used by `coach-profile/route.ts`; all "7-day" UI copy updated. New trials only — members already mid-trial keep their existing `trial_expires_at`.
- **"Today's pick" badge** (`block-workout-preview.tsx`) moved right, beside the chevron — inline after the title it wrapped flush-left on phones.
- **Exercise videos** — new `exercise-video.tsx` (`ExerciseVideo`/`ExerciseYoutubeEmbed`/`PreloadExerciseVideo`): black backdrop + spinner until the first frame, used everywhere a technique clip plays; the workout flow preloads the next exercise's clip. Root cause of the slowness found in the files themselves: all 76 uploads are 1080×1920 at ~12 Mbps (7–12 MB each, 556 MB total) **and have the `moov` atom at the end**, so nothing can render until most of the file arrives. Re-encoded locally to 720p CRF 27 with `+faststart` (30 MB total, visually identical). **Not yet uploaded** — the bulk overwrite of the live `exercise-videos` bucket was blocked by the permission classifier; Carl to decide (permission rule, or re-upload via podHq's exercise-videos page). Future uploads via that page will have the same problem unless compressed first.
- **Splash screens were still Capacitor's placeholder** (blue X on white) on both platforms — same miss as the icon incident. Replaced with the logo on black; Android 12+ `windowSplashScreenBackground` black; `backgroundColor: '#000000'` in `capacitor.config.ts` (a cold emulator launch showed several seconds of white WebView between splash and sign-in). Verified on the emulator: splash → black → sign-in. Android versionCode 9 / 1.0.8 — Carl built the signed bundle and **submitted to Play review 2026-10-03**. iOS splash changed in the repo but untested (no Mac) — check it on the next iOS build for the Apple re-recording.
- Spinner verified in local dev by dispatching `loadeddata` (Chrome won't load media in the hidden automation window); real load speed needs checking on a phone once the compressed files are live. tsc/eslint/vitest (217) clean.


## Two-door unlock for Hove (PDK live) — 2026-10-04

Hove's PDK went live with three readers: main entrance, gym, recovery room. A Hove booking now shows two always-visible buttons, "Open main door" and "Open <room> door", both on the booking's normal unlock window (5 min before → slot end + 5). Carl chose two buttons over one that advances after a tap — at an unmanned site the member just taps the door they're standing at. `/api/unlock` takes `door: "entrance" | "room"` (default `room`; `entrance` needs `provider_config.entranceDeviceId`, set by podHq `0105`); main-door taps log as `main door: …` and don't start the session timer or jump to the workout. Single-door gyms unchanged. Also fixed: Home and `/bookings` now load a cross-gym booking's own resource, not just the home gym's. Verified locally (no doors tapped) incl. gym + recovery overlap; **live unlock at Hove still to do.** Full write-up: podHq `ROADMAP_HISTORY.md` #69.

