const scope = new URL(self.registration.scope);
const cachePrefix = "russian-dictionary:" + scope.pathname + ":";
const cacheName = cachePrefix + "bfb32aa8681c7106";
const paths = new Set(["index.html", "dictionary.webmanifest", "dictionary-192.png", "dictionary-512.png", "word-roots-license.txt", "word-audio/index.js", "word-audio/ru-01.mp3", "word-audio/ru-02.mp3", "word-audio/ru-03.mp3", "word-audio/ru-04.mp3", "word-audio/ru-05.mp3", "word-audio/ru-06.mp3", "word-audio/ru-07.mp3", "word-audio/ru-08.mp3"]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const assets = [...paths].map((path) => new Request(new URL(path, scope), { cache: "reload" }));
    await cache.addAll(assets);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(cachePrefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const relative = url.pathname.slice(scope.pathname.length) || "index.html";
  if (!paths.has(relative)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(new URL(relative, scope));
    return cached || fetch(event.request);
  })());
});
