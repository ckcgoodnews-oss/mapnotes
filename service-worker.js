'use strict';
const CACHE = 'mapnotes-shell-v4-20270101-recovery1';
const SHELL = ["index.html", "mapnotes-core.js", "help.html", "help.txt", "favicon.png", "manifest.webmanifest", "vendor/tailwind.css", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "icons/icon-192.png", "icons/icon-512.png", "vendor/leaflet/images/layers-2x.png", "vendor/leaflet/images/layers.png", "vendor/leaflet/images/marker-icon-2x.png", "vendor/leaflet/images/marker-icon.png", "vendor/leaflet/images/marker-shadow.png"];
const shellURLs = new Set(SHELL.map(p => new URL(p, self.registration.scope).href));
const indexURL = new URL('index.html', self.registration.scope).href;
self.addEventListener('install', event => {
 event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
 event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('mapnotes-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
 const request = event.request;
 if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
 const url = new URL(request.url); url.search = ''; url.hash = '';
 const canonical = url.href === self.registration.scope ? indexURL : url.href;
 if (!shellURLs.has(canonical)) return;
 if (request.mode === 'navigate') {
  event.respondWith(fetch(request).then(response => {
   if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(CACHE).then(cache => cache.put(canonical, copy))); }
   return response;
  }).catch(() => caches.match(canonical)));
 } else {
  event.respondWith(caches.match(canonical).then(hit => hit || fetch(request)));
 }
});
