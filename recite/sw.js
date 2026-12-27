"use strict";
const scope=self.registration.scope;
const prefix="oral-ui:"+scope+":";
const current=prefix+"2026-12-27.1";
// Only static application files are cacheable. Course data and takes are never requests.
const staticFiles=["index.html","style.css","manifest.webmanifest","main.mjs","ui.mjs","pack.mjs","trusted.mjs","capture.mjs","signal.mjs","judge.mjs","model.mjs","align.mjs","ort.mjs","ort-wasm-simd-threaded.mjs","NOTICES.txt","../dictionary-192.png","../dictionary-512.png"];
const allowed=new Set(staticFiles.map(f=>new URL(f,scope).href));
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(current);
  await cache.addAll([...allowed].map(f=>new Request(f,{cache:"reload"})));
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==current)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  url.search="";url.hash="";
  const key=url.href===scope?scope+"index.html":url.href;
  if(!allowed.has(key))return;
  event.respondWith(caches.open(current).then(async c=>(await c.match(key))||fetch(key)));
});
