// Updated 2026-07-07
const CACHE_NAME = "portfolio-cache-v6";
const PRE_CACHE = [
  "/index.html",
  "/about.html",
  "/projects.html",
  "/services.html",
  "/contact.html",
  "/404.html",
  "/500.html",
  "/assets/css/styles.css",
  "/assets/js/core/main.js",
  "/favicon.svg"
];

const isLocaleRequest = (requestUrl) => requestUrl.pathname.startsWith("/assets/i18n/");
const isDynamicAssetRequest = (requestUrl) =>
  requestUrl.pathname.startsWith("/assets/js/") ||
  requestUrl.pathname.startsWith("/assets/css/");
const isLiveCommitFeedRequest = (requestUrl) =>
  requestUrl.origin === "https://api.github.com" &&
  requestUrl.pathname === "/repos/Kage4Kyatto/portfolio/commits";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRE_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(event.request.url);

  if (isLiveCommitFeedRequest(requestUrl)) {
    event.respondWith(fetch(event.request));
    return;
  }

  if (requestUrl.origin === self.location.origin && requestUrl.pathname === "/api/blog/posts") {
    event.respondWith(fetch(event.request, { cache: "no-store" }));
    return;
  }

  if (requestUrl.origin === self.location.origin && requestUrl.pathname === "/blog/blog-posts.json") {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then(async (response) => {
          if (response.ok) {
            try {
              const cache = await caches.open(CACHE_NAME);
              await cache.put(event.request, response.clone());
            } catch (error) {
              console.warn("Unable to cache blog data for offline use.", error);
            }
          }
          return response;
        }, () => caches.match(event.request))
    );
    return;
  }

  if (
    isLocaleRequest(requestUrl) ||
    isDynamicAssetRequest(requestUrl) ||
    event.request.mode === "navigate"
  ) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (!response || response.status !== 200) {
            return response;
          }

          const cloned = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, cloned);
          });

          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }

      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200) {
          return response;
        }

        const cloned = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, cloned);
        });

        return response;
      });
    })
  );
});

