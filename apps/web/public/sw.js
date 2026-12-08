/* StrideApp service worker — dependency-free, versioned, offline-first. */
const CACHE_VERSION = "stride-v10";
const ROUTES = [
  "/",
  "/download/",
  "/privacy/",
  "/terms/",
  "/login/",
  "/signup/",
  "/onboarding/",
  "/welcome/courses/",
  "/today/",
  "/ask/",
  "/library/",
  "/study/",
  "/quiz/",
  "/progress/",
  "/settings/",
  "/offline/",
];
const STATIC_FILES = [
  "/manifest.webmanifest",
  "/robots.txt",
  "/icons/icon.svg",
  "/icons/avatar-owl.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
  "/fonts/Onest-Variable.woff2",
  "/fonts/Fredoka-Variable.woff2",
];
const OFFLINE_URL = "/offline/";
const NAV_TIMEOUT = 2500;

async function cacheAssetsFromHtml(cache, html) {
  const matches = [
    ...html.matchAll(/(?:src|href)="(\/(?:assets|icons|fonts)\/[^"]+)"/g),
  ];
  const urls = [...new Set(matches.map((match) => match[1]))];
  await Promise.allSettled(
    urls.map(async (url) => {
      const existing = await cache.match(url);
      if (existing) return;
      const response = await fetch(url, { cache: "reload" });
      if (response.ok) await cache.put(url, response);
    }),
  );
}

async function precacheRoute(cache, route) {
  try {
    const response = await fetch(route, { cache: "reload" });
    if (!response.ok) return;
    const html = await response.clone().text();
    await cache.put(route, response);
    await cacheAssetsFromHtml(cache, html);
  } catch {
    // One missing route must not break installation.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await Promise.allSettled(ROUTES.map((route) => precacheRoute(cache, route)));
      await Promise.allSettled(
        STATIC_FILES.map(async (file) => {
          try {
            const response = await fetch(file, { cache: "reload" });
            if (response.ok) await cache.put(file, response);
          } catch {
            // Ignore optional assets.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:css|js|mjs|woff2?|ttf|otf|png|jpe?g|svg|webp|avif|ico)$/.test(url.pathname)
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) void cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
}

async function networkFirst(request, timeoutMs = 0) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const network = fetch(request).then((response) => {
      if (response.ok) void cache.put(request, response.clone());
      return response;
    });
    if (timeoutMs > 0) {
      return await Promise.race([
        network,
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
      ]);
    }
    return await network;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw new Error("offline");
  }
}

async function handleNavigation(request) {
  try {
    return await networkFirst(request, NAV_TIMEOUT);
  } catch {
    const cache = await caches.open(CACHE_VERSION);
    const url = new URL(request.url);
    const direct = await cache.match(request);
    if (direct) return direct;
    const route = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
    const routeMatch = await cache.match(route);
    if (routeMatch) return routeMatch;
    const offline = await cache.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response("StrideApp is offline. Open it once while online to cache the app.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // API traffic is never cached; data lives in IndexedDB.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/v1/") ||
    url.pathname === "/healthz"
  ) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(JSON.stringify({ error: "You are offline.", code: "offline" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (url.origin !== self.location.origin) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(networkFirst(request));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/study/";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target);
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })(),
  );
});

self.addEventListener("push", (event) => {
  let payload = { title: "StrideApp", body: "A gentle nudge for your studies.", url: "/study/" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    // Keep the default payload.
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: payload.url },
    }),
  );
});

self.addEventListener("sync", (event) => {
  if (event.tag === "stride-outbox") {
    event.waitUntil(
      (async () => {
        const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const client of all) client.postMessage({ type: "FLUSH_OUTBOX" });
      })(),
    );
  }
});
