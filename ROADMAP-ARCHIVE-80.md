# PodHQ Client — Roadmap Archive 80

Reference-only, split out of ROADMAP.md on 2026-12-13 to keep it under the ~15,000-character `@`-import limit. Finished and stable: the Hove booking-length PDK access fix (2026-10-13).

## Hove unlock fix: booking-length PDK access — 2026-10-13

Hove unlocks all failed on 8 Oct with `PDK group "Booking Access" not found`, because Hove's PDK system ("Brighton") had no such group. Carl created it. `api/unlock/route.ts` now sends `accessUntil` (the end of the unlock window) to podHQ, which at Hove removes the member from the group once that time passes (podHq `0107`, 5-minute cron). Fairford Leys is unchanged (GymFlow manages its group). Full detail in podHq's `ROADMAP_HISTORY.md` #71. 10-15: PDK rule added (06:00–22:00); unlock window now never opens before `open_hour` (`unlock-window.ts`, 226 tests). **Outstanding:** a live test at Hove.
