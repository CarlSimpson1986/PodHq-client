// Sound for the unlock welcome (src/components/unlock-welcome.tsx): a
// pre-recorded AI-voice clip (the chime before it was removed 2026-12-12,
// Carl didn't like it)
// (public/sounds/unlock-welcome.mp3). A fixed clip, not live speech, so
// it sounds the same on every phone, Android WebView included, with no
// native plugin (Carl, 2026-12-08: device speech was too robotic). The
// member's name is shown on screen, not spoken.
//
// Browsers only allow sound after a user gesture, and the unlock
// request (GPS fix + door call) can take seconds, by which point the
// tap no longer counts. So primeUnlockSound() must run synchronously at
// the start of the tap handler (it also starts loading the clip);
// playUnlockWelcome() runs later, on success. Every failure is silent:
// sound is a nice-to-have, never a reason for the unlock flow to break.

const CLIP_URL = "/sounds/unlock-welcome.mp3";

let audioCtx: AudioContext | null = null;
let clipPromise: Promise<AudioBuffer | null> | null = null;

async function loadClip(ctx: AudioContext): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(CLIP_URL);
    if (!res.ok) return null;
    return await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export function primeUnlockSound(): void {
  try {
    if (typeof window === "undefined") return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audioCtx ??= new Ctx();
    void audioCtx.resume();
    clipPromise ??= loadClip(audioCtx);
  } catch {
    // ignore: no sound
  }
}

export function playUnlockWelcome(): void {
  try {
    const ctx = audioCtx;
    if (!ctx || ctx.state !== "running") return;
    void clipPromise?.then((buffer) => {
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
    });
  } catch {
    // ignore: no sound
  }
}
