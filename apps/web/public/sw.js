const CACHE_NAME = "agenda-app-v2";

const PRECACHE_URLS = [
  "/offline.html",
  "/site.webmanifest",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
  "/apple-touch-icon.png",
];

const STATIC_PREFIXES = ["/assets/", "/fonts/", "/marca/", "/insignias/"];
const STATIC_EXTENSIONS = [".css", ".js", ".png", ".svg", ".woff2"];

function isIgnoredPath(pathname) {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/ws" ||
    pathname.startsWith("/ws/") ||
    pathname.startsWith("/@vite/") ||
    pathname.startsWith("/src/")
  );
}

function isStaticAsset(pathname) {
  if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }
  return STATIC_EXTENSIONS.some((ext) => pathname.endsWith(ext));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (isIgnoredPath(url.pathname)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const fallback = await caches.match("/offline.html");
        return fallback ?? Response.error();
      }),
    );
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === "basic") {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkResponse = await networkPromise;
        return networkResponse ?? Response.error();
      }),
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() ?? {};
    } catch {
      try {
        payload = { body: event.data.text() };
      } catch {
        payload = {};
      }
    }
  }

  const title =
    typeof payload.title === "string" && payload.title.trim()
      ? payload.title.trim()
      : "AGENDA";
  const body =
    typeof payload.body === "string" && payload.body.trim()
      ? payload.body.trim()
      : "Tienes una nueva notificación en AGENDA.";
  const url =
    (payload.data &&
      typeof payload.data.url === "string" &&
      payload.data.url) ||
    (typeof payload.url === "string" && payload.url) ||
    "/dashboard";
  const tag =
    typeof payload.tag === "string" && payload.tag.trim()
      ? payload.tag.trim()
      : "agenda-notification";
  const icon =
    typeof payload.icon === "string" && payload.icon.trim()
      ? payload.icon.trim()
      : "/pwa-192x192.png";
  const badge =
    typeof payload.badge === "string" && payload.badge.trim()
      ? payload.badge.trim()
      : "/favicon-96x96.png";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      data: {
        ...(payload.data && typeof payload.data === "object"
          ? payload.data
          : {}),
        url,
      },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl =
    (event.notification.data &&
      typeof event.notification.data.url === "string" &&
      event.notification.data.url) ||
    "/dashboard";

  let targetUrl = `${self.location.origin}/dashboard`;
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    targetUrl =
      parsed.origin === self.location.origin
        ? parsed.href
        : `${self.location.origin}/dashboard`;
  } catch {
    targetUrl = `${self.location.origin}/dashboard`;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          try {
            const clientOrigin = new URL(client.url).origin;
            if (clientOrigin !== self.location.origin) continue;
            if ("navigate" in client && client.url !== targetUrl) {
              await client.navigate(targetUrl).catch(() => null);
            }
            if ("focus" in client) {
              return client.focus();
            }
          } catch {
            // Continue inspecting remaining clients.
          }
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
