# ROADMAP archive 82

Split out of ROADMAP.md on 2026-12-15 to keep it under the ~15,000-character import limit. Finished and stable: the signed-out Gift Voucher revert (2026-11-14) and the iPhone status-bar icon fix (2026-12-07).

## Revert + signed-out Gift Voucher — 2026-11-14

`e93c17b` (code-review fixes) reverted by `1c23409` while the App Store review account failed to sign in — it still failed with the revert live, so the code wasn't the cause (App Store Connect password didn't match; Carl reset it via `reset-appstore-review-password.mjs` + a manual `password_reset_completed` row, then signed in). Re-apply `e93c17b` after Apple's review, on Carl's go-ahead. Apple's 12 Nov 5.1.1(v) screenshot showed the signed-in Shop with three products, so `/gift-voucher` is now public too (exact path in `PUBLIC_PATHS`; `/gift-voucher/success` and `/api/checkout-voucher` stay gated): the guest Shop lists all three, and `BuyVoucherForm guest` keeps the amount picker but swaps "Go to Checkout" for "Sign in to buy". Verified on local dev: signed-out fetches (shop/gift-voucher 200, success → /login), guest voucher page renders with Sign in to buy → /login, member voucher page still has Go to Checkout and the picker works (£100 → 10 credits). tsc/eslint clean. Premium tab checked: personal coaching, no price list — account-based, left gated.

## iPhone: Pod Assist / Pod Coach icon under the status bar — 2026-12-07

iOS WebView runs under the status bar, so the top-right bubbles sat on the clock. Web-only fix: `viewport-fit=cover` + bubbles at `top-[calc(env(safe-area-inset-top)+1rem)]`. **Regression fixed 2026-12-10:** on Android, Capacitor 8 `SystemBars` sees `cover` and stops padding the WebView, so the bottom nav went under Samsung's nav buttons. `layout.tsx` now uses `generateViewport()` and omits `cover` for Android user agents (verified locally: Android UA gets no `cover`, iPhone UA does). **Not verified:** on a real Samsung or iPhone. Same day: every PageHero corner icon that linked to `/profile` (12 pages) is now a Home icon linking to `/`.

