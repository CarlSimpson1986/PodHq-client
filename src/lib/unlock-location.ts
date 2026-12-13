// The phone's location for a door unlock, plus how long the phone took to
// give it (sent to /api/unlock as gpsMs and stored in
// pod_access_events.timings_ms, podHq 0117): with up to 10s allowed, the
// location fix can be a large part of a slow unlock. A denied, unsupported
// or timed-out location comes back as null; the server then blocks the
// unlock with its own message.

export interface UnlockLocation {
  position: GeolocationPosition | null;
  gpsMs: number;
}

export async function getUnlockLocation(): Promise<UnlockLocation> {
  const startedAt = performance.now();
  let position: GeolocationPosition | null = null;
  try {
    position = await new Promise<GeolocationPosition>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000, maximumAge: 60000 });
    });
  } catch {
    position = null;
  }
  return { position, gpsMs: Math.round(performance.now() - startedAt) };
}
