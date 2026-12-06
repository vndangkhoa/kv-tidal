/**
 * KV-Tidal PWA Service Worker (v2)
 * - Handles App Shell Caching & Offline Resilience
 * - Network-First HTML Navigations so updated UI deployments appear immediately
 * - Never intercepts audio streams or backend/Subsonic API endpoints
 * - Renders Rich Media Push Notification Cards & Deep-Linking
 */

const CACHE_NAME = "kv-tidal-v2";
const STATIC_ASSETS = [
  "/manifest.json",
  "/favicon.ico",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

// Install Event: Cache Core Static Shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.debug("Non-critical cache addAll issue during SW install:", err);
      });
    })
  );
  self.skipWaiting();
});

// Activate Event: Clean Outdated Caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch Event: Network-First for navigations, Cache-First for static icons/manifest
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Never intercept or cache audio streams or dynamic backend APIs
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/rest/") ||
    url.pathname.includes("/stream") ||
    event.request.method !== "GET"
  ) {
    return;
  }

  // Network-first for HTML document navigations so fresh builds load immediately
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkRes;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match("/")))
    );
    return;
  }

  // Cache-first strategy for static icon/manifest assets
  if (
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".ico") ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkRes;
        });
      })
    );
  }
});

// Push Event: Display Rich Media Cards in Notification Tray
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "KV-Tidal", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "KV-Tidal | Lossless Audio";

  const options = {
    body: data.body || "New high-resolution music available.",
    icon: data.icon || "/icon-192.png",
    badge: "/icon-192.png",
    image: data.image || data.coverUrl || undefined,
    tag: data.tag || (data.trackId ? `track-${data.trackId}` : "kv-tidal-alert"),
    renotify: true,
    data: {
      url: data.url || (data.trackId ? `/?play=${data.trackId}` : "/"),
      trackId: data.trackId,
      action: data.action,
    },
    actions: [
      {
        action: "play",
        title: "▶ Play Now",
      },
      {
        action: "explore",
        title: "Explore",
      },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification Click Event: Deep-link and focus open window
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const action = event.action;
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          client.focus();
          if (action) {
            client.postMessage({
              type: "NOTIFICATION_ACTION",
              action,
              data: event.notification.data,
            });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
