/**
 * KV-Tidal PWA Service Worker (v4)
 * - Cache-First for hashed /_next/static/* chunks, icons & manifest
 * - Stale-While-Revalidate for safe JSON catalog APIs (/api/home, /api/trending, /api/search/trending, /api/library)
 * - Bounded Cache-First for raster cover art thumbnails
 * - Network-First HTML Navigations so updated UI deployments appear immediately
 * - Strict passthrough for audio streams, downloads, filesystem & settings endpoints
 * - Renders Rich Media Push Notification Cards & Deep-Linking
 */

const SHELL_CACHE = "kv-tidal-shell-v4";
const API_CACHE = "kv-tidal-api-v4";
const MEDIA_CACHE = "kv-tidal-media-v4";
const ACTIVE_CACHES = [SHELL_CACHE, API_CACHE, MEDIA_CACHE];

const STATIC_ASSETS = [
  "/manifest.json",
  "/favicon.ico",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

const SWR_API_PATHS = new Set([
  "/api/home",
  "/api/home/",
  "/api/trending",
  "/api/trending/",
  "/api/search/trending",
  "/api/search/trending/",
  "/api/library",
  "/api/library/",
]);

const MEDIA_HOSTS = new Set([
  "is1-ssl.mzstatic.com",
  "images.unsplash.com",
  "resources.tidal.com",
]);

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const excess = keys.length - maxEntries;
      for (let i = 0; i < excess; i++) {
        await cache.delete(keys[i]);
      }
    }
  } catch {
    // Ignore cache trim errors
  }
}

// Install Event: Cache Core Static Shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => {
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
          keys
            .filter((key) => !ACTIVE_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch Event
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);

  // Strict passthrough for audio streams, downloads, FS browsing, settings, and live search
  if (
    url.pathname.startsWith("/api/stream") ||
    url.pathname.startsWith("/api/download") ||
    url.pathname.startsWith("/api/fs") ||
    url.pathname.startsWith("/api/settings") ||
    url.pathname.startsWith("/api/devices") ||
    url.pathname.startsWith("/rest/stream") ||
    url.pathname.includes("/stream")
  ) {
    return;
  }

  // Stale-While-Revalidate for warm catalog JSON APIs
  if (url.origin === self.location.origin && SWR_API_PATHS.has(url.pathname)) {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        const networkPromise = fetch(event.request)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200) {
              cache.put(event.request, networkRes.clone());
            }
            return networkRes;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const networkRes = await networkPromise;
        return networkRes || new Response("{}", { status: 503, headers: { "Content-Type": "application/json" } });
      })
    );
    return;
  }

  // Never cache other /api/ or /rest/ endpoints except local cover art
  const isCoverArt =
    url.origin === self.location.origin && url.pathname === "/rest/getCoverArt.view";
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/api/") || (url.pathname.startsWith("/rest/") && !isCoverArt))
  ) {
    return;
  }

  // Bounded Cache-First for cover art thumbnails (local & CDN)
  if (isCoverArt || MEDIA_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        try {
          const networkRes = await fetch(event.request);
          const ct = (networkRes && networkRes.headers.get("content-type")) || "";
          if (
            networkRes &&
            (networkRes.status === 200 || networkRes.type === "opaque") &&
            !ct.includes("image/svg+xml")
          ) {
            cache.put(event.request, networkRes.clone());
            event.waitUntil(trimCache(MEDIA_CACHE, 300));
          }
          return networkRes;
        } catch (err) {
          throw err;
        }
      })
    );
    return;
  }

  // Only handle same-origin assets below
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML document navigations so fresh builds load immediately
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return networkRes;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match("/")))
    );
    return;
  }

  // Cache-first for hashed Next.js static chunks & core icons/manifest
  if (
    url.pathname.startsWith("/_next/static/") ||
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
            caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, clone));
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
              trackId: event.notification.data?.trackId,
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
