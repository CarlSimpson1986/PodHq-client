# PodHQ Client — Roadmap Archive 79

Reference-only, split out of ROADMAP.md on 2026-12-12 to keep it under the ~15,000-character `@`-import limit. Finished and stable: the Apple 5.1.1(v) guest browsing fix (2026-11-12).

## Apple 5.1.1(v): browse products without an account — 2026-11-12

Apple rejected build 13 (reviewed 12 Nov): the app required registering before browsing products. `/shop`, `/buy-membership` and `/buy-credits` are now in `proxy.ts`'s `PUBLIC_PATHS`; signed out, they show a gym picker (`guest-gym-picker.tsx`, default `GYM_NAMES[0]`) and that gym's real prices, with "Sign in to buy" in place of Buy/Subscribe (`guest` prop on both list components; no promo box, voucher redemption or booking link). Gift Voucher is hidden from the guest Shop (a purchase form). Guest Memberships/Credit Packs pages have a "Back to shop" link (no native back button). Checkout APIs stay gated. Sign-in page links "Browse memberships and credit packs". No native rebuild needed (app loads myfitpod.app). Verified: logged-out fetches (pages 200, `/gift-voucher`, `/book`, `/api/checkout` → `/login`), member pages unchanged in Chrome, and Carl clicked through the guest flow on his phone against a local production build. tsc/eslint/vitest 226 clean. **Outstanding:** reply to Apple and resubmit build 13.
