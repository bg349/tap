// Tap service worker. Deliberately minimal and safe:
//  - Never caches pages, API responses or anything signed-in (so no stale or leaked data).
//  - Caches only immutable build assets (/_next/static) and app icons, cache-first.
//  - If a page navigation fails because the phone is offline, shows /offline.
const CACHE = "tap-static-v2";
const OFFLINE = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE).then((r) => r || Response.error())));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

// Web push: show the notification, and open Tap when it's tapped.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(show(data));
});

// Reactions and comments on the same post arrive with the same tag. Fold them into one alert that
// updates in place ("Ana and 2 others reacted") instead of stacking one alert per tap.
async function show(data) {
  let title = data.title || "Tap";
  let body = data.body || "";
  let extra = {};
  let isUpdate = false;
  const m = data.merge;
  if (m && data.tag) {
    let prev = null;
    try { prev = (await self.registration.getNotifications({ tag: data.tag }))[0] || null; } catch { /* fall through */ }
    // Titles can repeat across days ("Playing chess"), so only fold alerts that are close together in time.
    if (prev && Date.now() - ((prev.data && prev.data.at) || 0) < 6 * 3600 * 1000) {
      isUpdate = true;
      const pd = prev.data || {};
      const names = Array.isArray(pd.names) ? pd.names.slice() : [];
      if (!names.includes(m.who)) names.push(m.who);
      const count = (pd.count || 1) + 1;
      extra = { names, count, at: (prev.data && prev.data.at) || Date.now() };
      if (m.kind === "reaction") {
        const others = names.length - 1;
        title = others > 0 ? `${names[0]} and ${others} other${others === 1 ? "" : "s"} reacted` : `${m.who} reacted ${m.emoji || ""}`.trim();
        body = `to ${m.item}`;
      } else {
        title = `${count} new comments on ${m.item}`;
        body = `${m.who}: ${m.text || ""}`.slice(0, 140);
      }
    } else {
      extra = { names: [m.who], count: 1, at: Date.now() };
    }
  }
  if (!isUpdate) await bumpBadge(); // an update to an alert already counted adds nothing new
  await self.registration.showNotification(title, {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: data.tag,
    data: { url: data.url || "/notifications", ...extra },
  });
}

// Icon badge: the push doesn't carry a count, so keep a plain number (no personal data) and add one per push.
// The app replaces it with the exact unread count whenever it is opened, and clears it on sign-out.
async function bumpBadge() {
  try {
    const c = await caches.open("tap-badge");
    const hit = await c.match("/__badge");
    const n = (hit ? parseInt(await hit.text(), 10) || 0 : 0) + 1;
    await c.put("/__badge", new Response(String(n)));
    if (self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
  } catch { /* badges are a nicety */ }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/notifications", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.location.origin) && "focus" in c) {
          c.navigate(target).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
