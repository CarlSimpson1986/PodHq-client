// myfitpod:// links that bring the member back into the phone app
// (2026-12-17), read by src/components/native-link-handler.tsx.

/** The in-app page a myfitpod:// link points at, or null if it isn't one of ours. */
export function appPathFromLink(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "myfitpod:") return null;
  // myfitpod://health?x=1 parses with "health" as the host.
  const path = `/${url.host}${url.pathname === "/" ? "" : url.pathname}`;
  if (!/^\/[a-z0-9\-/]*$/.test(path)) return null;
  return `${path}${url.search}`;
}
