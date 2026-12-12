// First word of a member's stored name ("Carl Simpson" -> "Carl"), or
// null for a blank name, so callers pick their own fallback.
export function firstName(name: string | null | undefined): string | null {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first ? first : null;
}
