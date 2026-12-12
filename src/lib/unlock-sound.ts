// Sound for the unlock welcome (src/components/unlock-welcome.tsx): a
// short synthesised chime, then a pre-recorded AI-voice clip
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

function playChime(ctx: AudioContext): void {
  // Rising major arpeggio (D5, F#5, A5, D6), soft bell-like envelope.
  const notes = [587.33, 739.99, 880, 1174.66];
  const start = ctx.currentTime + 0.05;
  notes.forEach((freq, i) => {
    const t = start + i * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.95);
  });
}

export function playUnlockWelcome(): void {
  try {
    const ctx = audioCtx;
    if (!ctx || ctx.state !== "running") return;
    playChime(ctx);
    const clip = clipPromise;
    setTimeout(() => {
      void clip?.then((buffer) => {
        if (!buffer) return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start();
      });
    }, 650);
  } catch {
    // ignore: no sound
  }
}
