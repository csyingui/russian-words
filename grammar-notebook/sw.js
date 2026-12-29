"use strict";

importScripts("media-range.js");

const scope = self.registration.scope;
const cacheName = "grammar-review-v3-audio-" + scope;
const assetPaths = new Set(["", "index.html", "app.js", "style.css", "icon-192.png", "icon-512.png", "manifest.webmanifest"]);
const supplementalPaths = new Set(["word-roots.html", "word-roots-license.txt", "manual-dative-chart.png", "ebook-cyrillic.woff2"]);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assetPaths]))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(
    key => key.startsWith("grammar-review-") && key.endsWith("-" + scope) && key !== cacheName
  ).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !event.request.url.startsWith(scope)) return;
  const path = new URL(event.request.url).pathname.slice(new URL(scope).pathname.length);
  const pronunciation = /^word-audio\/(?:index(?:-v2)?\.js|ru-(?:v2-)?\d+\.mp3)$/.test(path);
  const ebookChapter = /^ebook\/chapter-\d{2}\.json$/.test(path);
  if (path !== "notes.json" && !assetPaths.has(path) && !supplementalPaths.has(path) && !pronunciation && !ebookChapter) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (pronunciation && path.endsWith(".mp3")) {
      const url = new URL(path, scope);
      const cached = await cache.match(url);
      if (cached) return mediaRangeResponse(event.request, cached);
      // Store the full MP3 so any later byte range is available offline.
      const response = await fetch(url, { cache: "no-store" });
      if (response.status === 200) await cache.put(url, response.clone());
      return mediaRangeResponse(event.request, response);
    }
    try {
      const response = await fetch(event.request, { cache: "no-store" });
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(event.request) ??
        (event.request.mode === "navigate" ? await cache.match(scope) : undefined);
      if (saved) return saved;
      throw error;
    }
  })());
});
