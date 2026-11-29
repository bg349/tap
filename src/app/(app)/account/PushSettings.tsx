"use client";

import { useEffect, useState, useTransition } from "react";
import { card } from "@/components/ui";
import { removePushSubscription, savePushSubscription, setPushPref, setQuietHours, type PushPrefs } from "@/lib/push/actions";

const TYPES: { key: keyof PushPrefs; label: string }[] = [
  { key: "friend_request", label: "Friend requests" },
  { key: "friend_accepted", label: "Accepted requests" },
  { key: "reaction", label: "Reactions" },
  { key: "comment", label: "Comments" },
  { key: "join_in", label: "Join-ins" },
  { key: "tapcap", label: "Daily TapCap (drops at 8 PM)" },
];

function Switch({ on, label, onToggle, disabled }: { on: boolean; label: string; onToggle: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-[var(--brand)]" : "bg-[var(--border)]"}`}
    >
      <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function toB64(buf: ArrayBuffer | null) {
  if (!buf) return "";
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function hourLabel(h: number) {
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
}
function HourSelect({ label, value, onChange }: { label: string; value: number; onChange: (h: number) => void }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-10 rounded-lg border border-[var(--border)] bg-transparent px-3"
    >
      {Array.from({ length: 24 }, (_, h) => (
        <option key={h} value={h}>{hourLabel(h)}</option>
      ))}
    </select>
  );
}

type State = "checking" | "unsupported" | "blocked" | "off" | "on";

export function PushSettings({ initial, vapidKey, quiet }: { initial: PushPrefs; vapidKey: string; tapcapHour?: number | null; quiet?: { start: number; end: number } | null }) {
  const [state, setState] = useState<State>("checking");
  const [prefs, setPrefs] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [q, setQ] = useState<{ start: number; end: number } | null>(quiet ?? null);
  const saveQuiet = (next: { start: number; end: number } | null) => {
    setQ(next);
    start(async () => { await setQuietHours(next ? next.start : null, next ? next.end : null); });
  };

  useEffect(() => {
    (async () => {
      if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        setState(sub && Notification.permission === "granted" ? "on" : "off");
      } catch {
        setState("off");
      }
    })();
  }, [vapidKey]);

  const enable = () =>
    start(async () => {
      setError(null);
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") return setState(perm === "denied" ? "blocked" : "off");
        const reg = await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
        const res = await savePushSubscription(
          { endpoint: sub.endpoint, p256dh: toB64(sub.getKey("p256dh")), auth: toB64(sub.getKey("auth")) },
          navigator.userAgent,
        );
        if (!res.ok) {
          await sub.unsubscribe().catch(() => {});
          return setError(res.error);
        }
        setState("on");
      } catch {
        setError("Couldn't turn notifications on in this browser.");
      }
    });

  const disable = () =>
    start(async () => {
      setError(null);
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          await removePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
      } catch {}
      setState("off");
    });

  const toggleType = (key: keyof PushPrefs) => {
    const next = !prefs[key];
    setPrefs((p) => ({ ...p, [key]: next }));
    start(async () => { await setPushPref(key, next); });
  };

  const on = state === "on";
  return (
    <section className={`${card} mt-6`}>
      <h2 className="font-semibold">Notifications on this device</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Get a push when someone sends a friend request, accepts yours, reacts to or comments on your activity.
      </p>

      {state === "unsupported" && (
        <p className="mt-4 text-sm text-[var(--muted)]">
          This browser can&apos;t do push notifications. On iPhone, tap Share, then Add to Home Screen, and open Tap from there.
        </p>
      )}
      {state === "blocked" && (
        <p className="mt-4 text-sm text-[var(--muted)]">
          Notifications are blocked for Tap. Allow them in your browser&apos;s site settings, then come back here.
        </p>
      )}
      {(state === "off" || state === "on" || state === "checking") && (
        <div className="mt-4 flex items-center gap-4">
          <div className="min-w-0 flex-1 text-sm font-medium">{on ? "Push notifications are on" : "Turn on push notifications"}</div>
          <Switch on={on} label="Push notifications on this device" disabled={busy || state === "checking"} onToggle={on ? disable : enable} />
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}

      {on && (
        <ul className="mt-5 divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {TYPES.map((t) => (
            <li key={t.key} className="flex items-center gap-4 py-3">
              <span className="min-w-0 flex-1 text-sm">{t.label}</span>
              <Switch on={prefs[t.key]} label={t.label} onToggle={() => toggleType(t.key)} />
            </li>
          ))}
        </ul>
      )}

      {on && (
        <div className="mt-2 border-t border-[var(--border)] pt-4">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">Quiet hours</div>
              <p className="mt-1 text-sm text-[var(--muted)]">Hold pushes overnight. Everything still waits in your notifications.</p>
            </div>
            <Switch on={q !== null} label="Quiet hours" onToggle={() => saveQuiet(q ? null : { start: 22, end: 8 })} />
          </div>
          {q && (
            <div className="mt-3 flex items-center gap-2 text-sm">
              <HourSelect label="From" value={q.start} onChange={(h) => saveQuiet({ ...q, start: h })} />
              <span className="text-[var(--muted)]">to</span>
              <HourSelect label="To" value={q.end} onChange={(h) => saveQuiet({ ...q, end: h })} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
