// Housemate service worker. Deliberately small; see docs/04-architecture.md.
//
// What it caches:
//   - the offline page and icons (at install)
//   - Next.js build files under /_next/static/ (hashed, never change)
// What it never caches: pages, data, server actions, anything from Supabase.
// Household money data must always be fresh, and must not linger on a phone.

const VERSION = "v2";
const SHELL = `housemate-shell-${VERSION}`;
const STATIC = `housemate-static-${VERSION}`;
const SHELL_URLS = ["/offline", "/icons/icon-192.png", "/icons/icon-512.png"];
const MAX_STATIC_ENTRIES = 200;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll(SHELL_URLS);
      // Also cache the CSS/JS the offline page needs, so it renders styled.
      const html = await (await shell.match("/offline")).text();
      const assets = [
        ...new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) ?? []),
      ];
      const statics = await caches.open(STATIC);
      await Promise.all(assets.map((url) => statics.add(url).catch(() => {})));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [SHELL, STATIC];
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("housemate-") && !keep.includes(key))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (const request of keys.slice(
    0,
    Math.max(0, keys.length - MAX_STATIC_ENTRIES),
  )) {
    await cache.delete(request);
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: always the network. If it fails, the offline page.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        async () => (await caches.match("/offline")) ?? Response.error(),
      ),
    );
    return;
  }

  // Build files: cache first (their names change whenever their content does).
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC);
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) {
          await cache.put(request, response.clone());
          trim(cache);
        }
        return response;
      })(),
    );
  }
  // Everything else goes straight to the network, untouched.
});

// ── Phone notifications (Web Push) ─────────────────────────────────────────
self.addEventListener("push", (event) => {
  let data = { title: "Housemate", body: "", href: "/", tag: undefined };
  try {
    data = { ...data, ...event.data.json() };
  } catch {
    // not JSON: show a plain notification
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag,
      data: { href: data.href },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data?.href ?? "/";
  const url = new URL(href.startsWith("/") ? href : "/", self.location.origin)
    .href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          return client.navigate(url);
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
