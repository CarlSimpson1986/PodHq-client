"use client";

import { useState } from "react";
import { LockIcon } from "@/components/icons";
import { UnlockWelcome } from "@/components/unlock-welcome";
import { primeUnlockSound } from "@/lib/unlock-sound";

type Door = "entrance" | "room";

const UNLOCKED_MESSAGE = "Unlocked — door should open now.";
// Roughly how long the lock stays open after an unlock; the app has no
// live door state, so the note shows for about that long only.
const UNLOCKED_MESSAGE_MS = 5000;

// For a booking behind a shared main door (Hove, podHq 0105): two
// separate, always-visible buttons in walking order — main door, then the
// room's own. Carl's call 2026-10-04, over one button that switches to the
// next door after a tap: at an unmanned site a member must only ever need
// to know which door they're standing at. A guessed "next door" goes wrong
// exactly when it matters — a relocked main door, a timed-out reply that
// actually opened, or popping out to the car mid-session. Single-door
// resources keep their existing one-button flow and never render this.
export function DoorUnlockButtons({
  bookingId,
  roomLabel,
  requiresLocation,
  onRoomUnlocked,
  memberFirstName,
}: {
  bookingId: number;
  roomLabel: string;
  requiresLocation: boolean;
  onRoomUnlocked: () => void;
  memberFirstName: string | null;
}) {
  const [unlocking, setUnlocking] = useState<Door | null>(null);
  // Welcome splash on the first door that opens in this visit (usually
  // the main door); a later door skips it. Which door it was decides
  // what happens after: the room door moves on to the workout.
  const [welcomeDoor, setWelcomeDoor] = useState<Door | null>(null);
  const [welcomed, setWelcomed] = useState(false);
  const [messages, setMessages] = useState<Record<Door, string>>({ entrance: "", room: "" });

  async function unlock(door: Door) {
    primeUnlockSound();
    setMessages((prev) => ({ ...prev, [door]: "" }));
    setUnlocking(door);
    try {
      // Same GPS rule as the single-door buttons: only ask when the
      // server will actually check it.
      let position: GeolocationPosition | null = null;
      if (requiresLocation) {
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
      }

      const res = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId,
          door,
          ...(position ? { latitude: position.coords.latitude, longitude: position.coords.longitude } : {}),
        }),
      });
      const body = await res.json();
      setMessages((prev) => ({ ...prev, [door]: body.status === "ok" ? UNLOCKED_MESSAGE : body.message }));
      // The door relocks after a few seconds, so the "Unlocked" note
      // mustn't stay on screen after it (Carl, 2026-12-12: back from the
      // welcome splash it still said unlocked). Errors stay until retried.
      if (body.status === "ok") {
        setTimeout(() => {
          setMessages((prev) => (prev[door] === UNLOCKED_MESSAGE ? { ...prev, [door]: "" } : prev));
        }, UNLOCKED_MESSAGE_MS);
      }
      // Only the room door moves on to the workout — after the main door
      // the member still needs this screen for the next one.
      if (body.status === "ok" && !welcomed) {
        setWelcomed(true);
        setWelcomeDoor(door);
      } else if (body.status === "ok" && door === "room") {
        setTimeout(onRoomUnlocked, 900);
      }
    } catch {
      setMessages((prev) => ({ ...prev, [door]: "Something went wrong. Try again." }));
    } finally {
      setUnlocking(null);
    }
  }

  const doors: { door: Door; label: string }[] = [
    { door: "entrance", label: "Open main door" },
    { door: "room", label: `Open ${roomLabel.toLowerCase()} door` },
  ];

  return (
    <div className="mt-3 space-y-2">
      {welcomeDoor && (
        <UnlockWelcome
          firstName={memberFirstName}
          onDone={() => {
            const door = welcomeDoor;
            setWelcomeDoor(null);
            if (door === "room") onRoomUnlocked();
          }}
        />
      )}
      {doors.map(({ door, label }) => (
        <div key={door}>
          <button
            onClick={() => unlock(door)}
            disabled={unlocking !== null}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-card-light-foreground px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <LockIcon className="h-4 w-4" />
            {unlocking === door ? "Unlocking..." : label}
          </button>
          {messages[door] && <p className="mt-1 text-center text-xs text-card-light-muted">{messages[door]}</p>}
        </div>
      ))}
    </div>
  );
}
