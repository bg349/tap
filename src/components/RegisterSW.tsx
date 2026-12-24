"use client";

import { useEffect, useState } from "react";

/**
 * Registers the tiny service worker (static assets + offline page only) and keeps a long-lived home-screen app current:
 * it checks for a new version whenever the app comes back to the front, and offers a one-tap refresh when one lands.
 */
export function RegisterSW() {
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    const hadController = !!sw.controller; // first-ever install isn't an "update"
    let hiddenAt = 0;
    let pending = false;
    let reg: ServiceWorkerRegistration | undefined;
    sw.register("/sw.js", { scope: "/" }).then((r) => { reg = r; }).catch(() => {});

    const onChange = () => { if (hadController) { pending = true; setUpdated(true); } };
    sw.addEventListener("controllerchange", onChange);

    const onVis = () => {
      if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
      void reg?.update().catch(() => {});
      // Away for a while and a newer version is waiting: reload quietly, unless they were typing.
      const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (pending && hiddenAt && Date.now() - hiddenAt > 5 * 60_000 && !typing) location.reload();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => { sw.removeEventListener("controllerchange", onChange); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  if (!updated) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 pl-4 text-sm shadow-[var(--shadow)]">
      <span className="flex-1">Tap just got an update.</span>
      <button type="button" onClick={() => location.reload()} className="h-11 rounded-full bg-[var(--brand)] px-6 font-semibold text-[var(--brand-ink)]">Refresh</button>
    </div>
  );
}
