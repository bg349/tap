/** Where a signed-out visitor was headed, remembered through sign-in, sign-up, email confirmation and onboarding. */
export const NEXT_COOKIE = "tap_next";
export const NEXT_MAX_AGE = 60 * 60 * 3;

// Auth screens themselves are never a destination (would loop), and onboarding is decided by the app.
const NEVER = ["/login", "/signup", "/auth", "/forgot-password", "/reset-password", "/onboarding"];
// Signed-in-only pages. /invite/<handle>, /circle/<token> and /profile are public and keep their own cookies.
const PRIVATE = ["/notifications", "/tapcap", "/friends", "/account", "/first-month", "/u", "/p", "/n", "/welcome", "/groups", "/leaderboard", "/admin"];

/**
 * Only same-site paths are allowed: anything that a browser could read as another site
 * ("//host", "/\\host", tabs or newlines that get stripped into "//", absolute URLs) is refused.
 */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 500) return null;
  if (!/^\/(?![/\\])/.test(raw)) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return null;
  try {
    const base = "https://tap.invalid";
    const u = new URL(raw, base);
    if (u.origin !== base) return null;
    if (NEVER.some((p) => u.pathname === p || u.pathname.startsWith(`${p}/`))) return null;
  } catch {
    return null;
  }
  return raw;
}

/** Pages that send a signed-out visitor to the login screen, so their address is worth remembering. */
export function isPrivatePath(pathname: string): boolean {
  if (pathname === "/invite") return true;
  return PRIVATE.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
