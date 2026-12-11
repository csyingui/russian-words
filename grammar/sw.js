"use strict";

const scope = self.registration.scope;
const cacheName = "grammar-review-v1-" + scope;
const assetPaths = new Set(["", "index.html", "app.js", "style.css", "icon-192.png", "icon-512.png", "manifest.webmanifest"]);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assetPaths])));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(
    key => key.startsWith("grammar-review-") && key.endsWith("-" + scope) && key !== cacheName
  ).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !event.request.url.startsWith(scope)) return;
  const path = event.request.url.slice(scope.length);
  if (path !== "notes.json" && !assetPaths.has(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(event.request);
      if (saved) return saved;
      throw error;
    }
  })());
});
