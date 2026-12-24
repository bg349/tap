import { button, input, label } from "@/components/ui";
import { CODE_SERVICES, type OneTapSource } from "@/lib/verification/config";

const MESSAGES: Record<string, string> = {
  taken: "Another Tap account has already verified that account.",
  state: "That sign-in expired. Please try again.",
  server: "We couldn't reach that Mastodon server. Check the address (like mastodon.social) and try again.",
  failed: "Couldn't confirm the sign-in. Please try again, or use the code instead.",
};

/**
 * Prove ownership by signing in with the app itself: one tap, no code to paste. Tap only reads the username and keeps no
 * access. The code step stays below it as the fallback.
 */
export function OneTap({ source, result, upgrade = false }: { source: OneTapSource; result?: string; upgrade?: boolean }) {
  const name = CODE_SERVICES[source].name;
  const mine = result?.startsWith(`${source}:`) ? result.slice(source.length + 1) : null;
  return (
    <div className="mt-4">
      {source === "mastodon" ? (
        <form action="/api/signin/mastodon/start" method="get">
          <label htmlFor="one-tap-server" className={label}>Your Mastodon server</label>
          <div className="mt-2 flex flex-col gap-2">
            <input id="one-tap-server" name="server" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="e.g. mastodon.social" className={input} />
            <button type="submit" className={button}>{upgrade ? "Verify with Mastodon" : "Sign in with Mastodon"}</button>
          </div>
        </form>
      ) : (
        <a href="/api/signin/lichess/start" className={`${button} inline-flex w-full items-center justify-center sm:w-auto`}>
          {upgrade ? "Verify with Lichess" : "Sign in with Lichess"}
        </a>
      )}
      <p className="mt-2 text-xs text-[var(--muted)]">
        Sign in on {name}&apos;s own page and approve. Tap learns only your username, never your password, and keeps no access afterwards.
      </p>
      {mine === "ok" && <p className="mt-3 text-sm text-[var(--win-text)]">{name} verified.</p>}
      {mine && mine !== "ok" && <p role="alert" className="mt-3 text-sm text-[var(--loss)]">{MESSAGES[mine] ?? MESSAGES.failed}</p>}
    </div>
  );
}
