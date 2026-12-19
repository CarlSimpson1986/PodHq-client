import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Inter } from "next/font/google";
import { RegisterServiceWorker } from "@/components/register-service-worker";
import { NativePushListener } from "@/components/native-push-listener";
import { NativeLinkHandler } from "@/components/native-link-handler";
import { AppLockGate } from "@/components/app-lock-gate";
import { APP_LOCK_COOKIE, hasSessionCookie } from "@/lib/app-lock/state";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "My Fit Pod",
  description: "Book your pod session",
  applicationName: "My Fit Pod",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

// The iOS shell's WebView already runs under the status bar; "cover" is
// what makes WebKit report env(safe-area-inset-*) as non-zero, so fixed
// top-corner UI (the Pod Assist / Pod Coach bubbles) can sit below the
// clock/battery instead of on top of them.
//
// Never sent to Android (2026-12-10): Capacitor 8's SystemBars plugin
// reads this meta tag, and when it sees viewport-fit=cover it stops
// padding the WebView clear of the system bars and draws edge-to-edge
// instead. The bottom nav then sat under Samsung's navigation buttons and
// couldn't be tapped. Without "cover", Android pads the app as before.
export async function generateViewport(): Promise<Viewport> {
  const userAgent = (await headers()).get("user-agent") ?? "";
  const isAndroid = /Android/i.test(userAgent);
  return {
    themeColor: "#0a0a0b",
    colorScheme: "dark",
    ...(isAndroid ? {} : { viewportFit: "cover" as const }),
  };
}

// CSP uses a fresh per-request nonce (see proxy.ts), which only exists at
// request time — a statically prerendered page has no request to draw one
// from, so every route must render dynamically for the nonce embedded in
// Next's own inline hydration scripts to match the nonce in that response's
// CSP header. Without this, those inline scripts get silently blocked by
// CSP and the page never hydrates (podHq hit this exact failure live).
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const appLocked =
    cookieStore.has(APP_LOCK_COOKIE) && hasSessionCookie(cookieStore.getAll().map((cookie) => cookie.name));

  return (
    <html lang="en-GB" className={`${inter.variable} h-full antialiased dark`}>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {appLocked && <AppLockGate />}
        <RegisterServiceWorker />
        <NativePushListener />
        <NativeLinkHandler />
        {children}
      </body>
    </html>
  );
}
