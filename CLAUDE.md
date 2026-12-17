@AGENTS.md
@ROADMAP.md

# PodHQ Client — Project Rules

## What this is
Member-facing PWA: book a pod session, unlock the door via Kisi. Sibling
project to `../podHq` (staff/admin analytics) — shares its Supabase project
(same `SUPABASE_URL`/keys) and its dark/gold Tailwind theme, but is a fully
separate Next.js app with its own repo and its own deploy. See ROADMAP.md
for build status; see podHq's CLAUDE.md/ROADMAP.md for the wider gym-name
list and its own tables (`Revenue`/`attendance`/`users_gyms` etc.) if
working across both apps in the same session.

## Stack
- Next.js 16+ (App Router, TypeScript, Tailwind CSS v4)
- Supabase (Postgres, Auth, RLS) — same project as podHQ, this app's tables
  live in podHQ's `supabase/migrations/` (`0009_pod_booking.sql`,
  `0010_create_booking_function.sql`), not duplicated here
- Kisi API for physical door unlock
- Deployed on Vercel, Git-connected auto-deploy on push to `main`
  (live at `www.myfitpod.app`; the old `podhq-client.vercel.app`
  address no longer exists, DEPLOYMENT_NOT_FOUND as of 2026-12-17)

## Deployment — `SECRET_ENCRYPTION_KEY` parity (real incident, twice)
- podHq and podhq-client are **separate Vercel projects with separate env
  vars** — `SECRET_ENCRYPTION_KEY` must be set to the *exact same value*
  in both Production (and Preview) environments. podHq's `/setup` UI
  encrypts a gym's Resend API key (`gym_resend_config`, migration `0037`)
  using podHq's copy; podhq-client only ever decrypts it, using its own
  copy (`src/lib/data/resend-config.ts`) — a mismatch fails AES-GCM's
  auth-tag check with `"Unsupported state or unable to authenticate
  data"`, not a clean "wrong key" error. The same key also
  encrypts/decrypts podhq-client's own Fitbit wearable OAuth tokens
  (`src/lib/data/wearables.ts`).
- **Rotating the key is a 3-step, both-sides operation**: set the new
  value in podHq's Vercel *and* podhq-client's Vercel, redeploy both,
  then re-save every already-encrypted secret through its normal UI
  (Hove's Resend key via podHq's `/setup`) so the stored ciphertext
  actually matches the new key. A new key alone does nothing for
  ciphertext that was encrypted under the old one.
- **Don't verify via `vercel env pull`/`vercel env ls`** — a Vercel
  variable marked Sensitive can't be read back once saved, so those
  commands can look "wrong" even when the value is correct (a past
  investigation wasted real time on this false signal). The only real
  verification is a live functional test — a real signup at a gym with
  its own `gym_resend_config` row, checked against `notification_log`
  ending up `sent` (not just "no crash": `resend-config.ts` now catches a
  decrypt failure and silently falls back to the shared Resend account
  instead of crashing, so absence of an error no longer proves the key
  is right).
- **History**: this exact mismatch crashed real Aylesbury signups
  2026-08-22 (never root-caused at the time — "fixed" by removing
  Aylesbury's own `gym_resend_config` row rather than resolving the key)
  and crashed real Hove signups again some time before 2026-09-02, when
  it was finally root-caused, made non-crashing in code, and the key
  properly rotated on both sides. If a third gym's Resend connection
  ever breaks the same way, check this first before re-investigating
  from scratch.

## Session handoff
- Before any `git commit`/`git push` that wraps up a working session, add a
  short summary of that session to `ROADMAP.md` (matching its existing
  per-stage style: what changed, why, and what's verified vs. still
  outstanding) — so the next session opens with full context on where things
  left off, without needing to reconstruct it from the diff or chat history.
- Keep it proportionate: a small fix can be a sentence or two appended to the
  relevant stage; a new feature gets its own stage entry as usual.
- `ROADMAP.md` is `@`-included here, so it loads into every session's
  context automatically — keep it under Claude Code's ~15,000-character
  import limit. Older history lives in numbered, reference-only archives
  (`ROADMAP-ARCHIVE.md`, `ROADMAP-ARCHIVE-2.md`, ... ), read on demand and
  deliberately **not** `@`-included — `ROADMAP.md`'s own opening pointer
  note names the current range and split points, so it isn't duplicated
  (and left to go stale) here too. If `ROADMAP.md` grows too large again,
  split it the same way: move the oldest dated entries out to the next
  numbered file, leave a pointer note at the top of `ROADMAP.md`, and
  update that note's range — this paragraph itself shouldn't need to
  change again.

## Conventions
- All components: functional, TypeScript, named exports
- File naming: kebab-case for files, PascalCase for components
- API routes: all in `/app/api/`, server-side only, validate session on every route
- Supabase: verify the session with the caller's own client first, then
  query via `createAdminClient()` — never rely on RLS's `auth.uid()` as the
  actual authorization check (documented token-refresh timing gap in
  podHq's CLAUDE.md applies here too)
- Middleware lives in `src/proxy.ts`, not `middleware.ts` — Next 16's
  renamed convention; `middleware.ts` still works but is deprecated
- Styling: Tailwind only, black-and-white brand — matches the marketing
  site (myfitpod.co.uk) and app icon: black-dominant page chrome/hero/nav,
  with content rendered as white `.card-light` tiles floating on that
  black background. **Dashboard (`/dashboard`) is the canonical
  reference** (confirmed 2026-08-27, Carl: "I WANT THE COLOUR SCHEME TO
  BE THE SAME THROUGHOUT THE ENTIRE APP! USING THE MAIN DASHBOARD AS THE
  EXAMPLE") — every page should match its look: an outer plain padding
  div (no background, so black shows through) with `card-light` only on
  an inner div sized to its actual content, never `card-light` combined
  with `flex-1`/full-bleed padding on the same element (that produces a
  wall-to-wall white sheet with no visible black margin — the exact bug
  fixed across 22 files this session). Distinct content sections on one
  page (e.g. Profile's avatar/membership/Account-list/Booking-list/
  details blocks) get their own separate `card-light` tiles, not one
  shared sheet. Dark `.card-glass` is reserved for genuinely
  conversational UI (the Coach chat bubbles) — not a second general-
  purpose content-card style. Tokens in podHq's `globals.css`.
- Currency: GBP (£), 2 decimal places, thousands separator
- British English in all UI copy

## Security Rules (NON-NEGOTIABLE)
- NEVER read, display, log, or reference the contents of `.env.local` or any `.env*` file
- NEVER hardcode API keys, secrets, or credentials anywhere in the codebase —
  `KISI_API_KEY` included, always via `process.env`, never inline
- The Kisi API key controls a physical door lock — treat it with the same
  care as a payment credential; rotate immediately on any suspected exposure
- All Supabase calls go through API routes — no client-side Supabase queries in production
- All API routes must validate the user session before returning data
- RLS must be enabled on every table with data

## Code Quality
- No `any` types — use proper TypeScript interfaces
- All API responses typed
- Error boundaries on every page
- Loading states on every data fetch
- No `console.log` in production code — use proper error logging
