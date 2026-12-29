importScripts("media-range.js");

const scope = new URL(self.registration.scope);
const cachePrefix = "russian-dictionary:" + scope.pathname + ":";
const cacheName = cachePrefix + "word-audio-native-20261230-a";
const paths = new Set(["index.html", "word-structure.js", "numerals.js", "dictionary.webmanifest", "dictionary-192.png", "dictionary-512.png", "word-roots-license.txt", "media-range.js", "word-audio/index-v2.js", "word-audio/ru-v2-01.mp3", "word-audio/ru-v2-02.mp3", "word-audio/ru-v2-03.mp3", "word-audio/ru-v2-04.mp3", "word-audio/ru-v2-05.mp3", "word-audio/ru-v2-06.mp3", "word-audio/ru-v2-07.mp3", "word-audio/ru-v2-08.mp3"]);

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
    if (cached && relative.endsWith(".mp3")) return mediaRangeResponse(event.request, cached);
    return cached || fetch(event.request);
  })());
});
