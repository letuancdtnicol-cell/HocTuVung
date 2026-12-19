const CACHE="hoc-tu-vung-v2";
const FILES=["./","./index.html","./style.css","./games.css","./app.js","./games.js","./manifest.webmanifest","./icon-192.png","./icon-512.png","./sql-wasm.js","./sql-wasm.wasm"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k.startsWith("hoc-tu-vung-")).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method==="GET"&&new URL(e.request.url).origin===self.location.origin)e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});
