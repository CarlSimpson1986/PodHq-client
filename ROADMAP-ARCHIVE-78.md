# PodHQ Client — Roadmap Archive 78

Reference-only, not auto-loaded. Split out of `ROADMAP.md` 2026-12-12 to
keep it within Claude Code's ~15,000-character `@`-import limit. Covers
the locked-out test member fix (2026-10-16), finished.

## Locked-out test member: reset links didn't clear the lock — 2026-10-16

Test member 155 (Tom, Hove) got into the app via "Forgot password" without setting a password, and stayed locked. `auth_events`: a password saved 8 Oct 13:59 (`password_reset_completed`); every password sign-in since has failed (10 across 15–16 Oct → `account_locked` 11:53); three reset links used, none saved a password. Ruled out (Carl's SQL on `auth.users`): email typed differently, no password, duplicate account. **Why the 8 Oct password never matched is unproven** — likely an iPhone-suggested strong password or an old saved one; Carl says it wasn't wrong. Three changes: (1) `complete-callback` logs `login_success` (detail `email link`) for the user the link signed in, so any email link clears a hard lock — before, only saving a password did, and there's no admin unlock. (2) Locked message says use "Forgot password?" instead of "Contact support". (3) `/reset-password` boxes start as plain text (`PasswordInput initiallyVisible`), so iOS doesn't offer a random strong password. **Verified on local dev** (Dev Test Member 151, Chrome): boxes render `type=text`; saved a new password → `/book`; signed out; signed in with it → `/`. tsc/eslint/vitest 226 clean. **Not verified:** (1) end to end — needs a real reset link (151's inbox is fake); check via `auth_events` for a `login_success` / `email link` row after Tom's next reset.
