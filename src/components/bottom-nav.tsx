"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, DumbbellIcon, ShopIcon, UserIcon, SparkleIcon } from "@/components/icons";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: HomeIcon, tourId: undefined },
  { href: "/book", label: "Book", icon: DumbbellIcon, tourId: "tour-nav-book" },
  { href: "/dashboard", label: "Premium", icon: SparkleIcon, tourId: "tour-nav-coach" },
  { href: "/shop", label: "Shop", icon: ShopIcon, tourId: "tour-nav-shop" },
  { href: "/profile", label: "Profile", icon: UserIcon, tourId: "tour-nav-profile" },
];

// Fixed at the bottom of every member-facing page (Home/Book/Premium/Shop/
// Profile), matching GymFlow's own tab bar (this tab added Stage 5 — the
// brief's original nav spec always had 5 tabs; Stages 1-4 used a card on
// Home since there was nothing to link a whole tab to yet. Labelled
// "Premium" not "Coach" as of 2026-08-27 — Carl: it's the entry point to
// the whole premium tier/trial, not just the AI Coach chat feature, and
// "Premium" matches the existing "10 Day Premium Trial" copy in
// trial-banner.tsx). Not shown on
// the auth pages (login/signup/forgot-password), or anywhere under /coach — the whole
// Coach section has its own nested nav bar (CoachBottomNav, see
// coach-bottom-nav.tsx) rather than this one, since it grew enough
// content (dashboard, profile, workout, nutrition) that Carl asked for it
// to feel like its own app-within-the-app, not more sections on one page.
// /coach-onboarding and /workout/[bookingId] still use neither bar —
// deliberately focused, no-nav-chrome flows.
// Pages reached through Shop: they show this bar too (2026-12-17) with
// Shop highlighted, plus a ShopBackLink at the top.
const SHOP_SUB_PAGES = ["/buy-credits", "/buy-membership", "/gift-voucher"];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-card-border bg-card">
      <div className="mx-auto flex w-full max-w-md items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || (item.href === "/shop" && SHOP_SUB_PAGES.includes(pathname));
          return (
            <Link
              key={item.href}
              id={item.tourId}
              href={item.href}
              prefetch={false}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-medium ${
                active ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              <item.icon className="h-6 w-6" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
