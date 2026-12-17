import Link from "next/link";
import { ArrowLeftIcon } from "@/components/icons";

// Top-of-page "back to Shop" link for the pages reached through Shop
// (credit packs, memberships, gift voucher). The native shell has no back
// button, and 2026-12-17 Carl found no way back from a long Croydon credit
// pack list: the old "Back to shop" link sat below every pack, off screen.
export function ShopBackLink() {
  return (
    <div className="mx-auto w-full max-w-md">
      <Link
        href="/shop"
        className="inline-flex min-h-11 items-center gap-1.5 pr-4 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Shop
      </Link>
    </div>
  );
}
