import { Capacitor } from "@capacitor/core";
import { BiometricAuth, BiometryError, BiometryErrorType } from "@aparajita/capacitor-biometric-auth";
import type { UnlockRecord } from "./state";

// The phone side of the app lock: its own Face ID, fingerprint or PIN.
// We never see or store any of them, only whether the check passed.

const UNLOCKED_KEY = "mfp.appLock.unlocked";
const LEFT_AT_KEY = "mfp.appLock.leftAt";

/** False on the website and on app versions from before the lock. */
export function isAppLockSupported(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable("BiometricAuthNative") &&
    Capacitor.isPluginAvailable("App")
  );
}

/** Whether the phone has a screen lock to check against. */
export async function phoneHasScreenLock(): Promise<boolean> {
  return (await BiometricAuth.checkBiometry()).deviceIsSecure;
}

export type PhoneCheck = "passed" | "cancelled" | "failed";

export async function checkItsYou(reason: string): Promise<PhoneCheck> {
  try {
    await BiometricAuth.authenticate({
      reason,
      allowDeviceCredential: true,
      androidTitle: "My Fit Pod",
      androidConfirmationRequired: false,
    });
    return "passed";
  } catch (error) {
    const cancelled =
      error instanceof BiometryError &&
      [BiometryErrorType.userCancel, BiometryErrorType.systemCancel, BiometryErrorType.appCancel].includes(error.code);
    return cancelled ? "cancelled" : "failed";
  }
}

// sessionStorage, because the phone empties it when the app is closed:
// a fresh open therefore always starts locked.
export function readUnlockRecord(): UnlockRecord {
  const leftAt = window.sessionStorage.getItem(LEFT_AT_KEY);
  return {
    unlocked: window.sessionStorage.getItem(UNLOCKED_KEY) === "1",
    leftAt: leftAt === null ? null : Number(leftAt),
  };
}

export function recordUnlocked() {
  window.sessionStorage.setItem(UNLOCKED_KEY, "1");
  window.sessionStorage.removeItem(LEFT_AT_KEY);
}

export function recordLocked() {
  window.sessionStorage.removeItem(UNLOCKED_KEY);
  window.sessionStorage.removeItem(LEFT_AT_KEY);
}

export function recordLeft(now: number) {
  window.sessionStorage.setItem(LEFT_AT_KEY, String(now));
}
