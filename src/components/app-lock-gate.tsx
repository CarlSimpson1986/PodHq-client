"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { LockIcon } from "@/components/icons";
import { shouldLock } from "@/lib/app-lock/state";
import {
  checkItsYou,
  isAppLockSupported,
  phoneHasScreenLock,
  readUnlockRecord,
  recordLeft,
  recordLocked,
  recordUnlocked,
} from "@/lib/app-lock/native";
import { signOutOnThisDevice } from "@/lib/sign-out-client";

type LockState = "checking" | "locked" | "open";

// Covers the app until the phone's own Face ID, fingerprint or PIN check
// passes (2026-12-19): on a fresh open and after five minutes away. The
// root layout renders it only when the lock is on, and it starts covered
// in the server's HTML so nothing shows before this script runs.
export function AppLockGate() {
  const [state, setState] = useState<LockState>("checking");
  const [message, setMessage] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const asking = useRef(false);
  const coverRef = useRef<HTMLDivElement>(null);

  const open = useCallback(() => {
    recordUnlocked();
    setMessage(null);
    setState("open");
  }, []);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setMessage(null);
    try {
      // The screen lock has since been removed from the phone, which
      // itself needs the PIN: there is nothing left to check against.
      if (!(await phoneHasScreenLock())) {
        open();
        return;
      }
      const result = await checkItsYou("Unlock My Fit Pod");
      if (result === "passed") open();
      else if (result === "failed") setMessage("That didn't work. Try again, or sign out and use your password.");
    } catch {
      setMessage("That didn't work. Try again, or sign out and use your password.");
    } finally {
      asking.current = false;
    }
  }, [open]);

  useEffect(() => {
    // Opens the cover, or keeps it up and asks.
    const evaluate = () => {
      if (!isAppLockSupported() || !shouldLock(readUnlockRecord(), Date.now())) {
        if (isAppLockSupported()) recordUnlocked();
        setState("open");
        return;
      }
      recordLocked();
      setState("locked");
      void ask();
    };

    evaluate();
    if (!isAppLockSupported()) return;

    const handle = App.addListener("appStateChange", ({ isActive }) => {
      // The phone's own prompt also counts as leaving and coming back.
      if (asking.current) return;
      const record = readUnlockRecord();
      if (!record.unlocked) return;
      if (!isActive) {
        if (record.leftAt === null) recordLeft(Date.now());
        return;
      }
      evaluate();
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  }, [ask]);

  // Keep a keyboard out of the page underneath. Not done with `inert` on
  // the page itself: React may not have finished hydrating it yet.
  const covered = state !== "open";
  useEffect(() => {
    const cover = coverRef.current;
    if (!covered || !cover) return;
    const keepFocus = () => {
      if (!cover.contains(document.activeElement)) cover.focus();
    };
    keepFocus();
    document.addEventListener("focusin", keepFocus);
    return () => document.removeEventListener("focusin", keepFocus);
  }, [covered]);

  async function signOut() {
    setSigningOut(true);
    setMessage(null);
    try {
      await signOutOnThisDevice();
    } catch {
      setMessage("Couldn't sign out. Check your connection and try again.");
      setSigningOut(false);
    }
  }

  if (!covered) return null;

  return (
    <div
      ref={coverRef}
      role="dialog"
      tabIndex={-1}
      aria-modal="true"
      aria-label="My Fit Pod is locked"
      className="fixed inset-0 z-[2147483647] flex flex-col items-center justify-center gap-4 bg-background p-6 text-center outline-none"
    >
      {state === "locked" && (
        <>
          <LockIcon className="h-10 w-10 text-accent" />
          <p className="text-lg font-semibold text-foreground">My Fit Pod is locked</p>
          {message && (
            <p role="alert" className="max-w-xs text-sm text-danger">
              {message}
            </p>
          )}
          <button
            type="button"
            onClick={() => void ask()}
            disabled={signingOut}
            className="mt-2 w-full max-w-xs rounded-lg bg-foreground px-4 py-3 text-sm font-semibold text-background hover:opacity-90 disabled:opacity-50"
          >
            Unlock
          </button>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="px-4 py-2 text-sm font-semibold text-muted-foreground underline disabled:opacity-50"
          >
            {signingOut ? "Signing out..." : "Sign out instead"}
          </button>
        </>
      )}
    </div>
  );
}
