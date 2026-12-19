/** Signs out on this device and opens the sign-in page. Throws if the request fails. */
export async function signOutOnThisDevice() {
  const res = await fetch("/api/auth/logout", { method: "POST" });
  if (!res.ok) throw new Error("Sign-out failed");
  // Belt-and-suspenders alongside the service worker's own allowlist
  // (see public/sw.js) — clears any page HTML the SW cached under an
  // older version, so a shared device doesn't risk serving the next
  // person who logs in a cached copy of this member's profile/bookings.
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("podhq-client-")).map((key) => caches.delete(key)));
  }
  // window.location, not router.push — a full reload is what actually
  // clears Next's in-memory Client Cache (staleTimes.dynamic, see
  // next.config.ts). router.push alone would leave this member's
  // cached Dashboard/Training/Nutrition pages sitting in memory for
  // the next person to log in on this device to briefly see.
  window.location.href = "/login";
}
