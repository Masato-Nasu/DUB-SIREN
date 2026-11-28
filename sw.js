"use strict";

const cachePrefix = "dub-siren:";
const cacheName = cachePrefix + "v0.3.16.1";
const scope = new URL(self.registration.scope);
const indexPath = new URL("index.html", scope).pathname;
const appPage = scope.href;
const assets = new Set([
  "./",
  "manifest.webmanifest",
  "locale.js",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "air-horn.wav",
  "rewind.wav",
  "thunder.wav?v=2"
].map(path => new URL(path, scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // The host redirects /index.html to /. Cache the final URL directly.
    await cache.addAll([...assets].map(url => new Request(url, { cache: "reload", redirect: "error" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isAppPage = url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === indexPath);
  if (request.mode === "navigate" && isAppPage) {
    // Network-first for app pages: a cached PWA must not hide a new release.
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok && !response.redirected) {
          await cache.put(appPage, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return (await cache.match(appPage)) || Response.error();
      }
    })());
    return;
  }

  if (!assets.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const response = await cache.match(url.href);
    return response && !response.redirected ? response : fetch(request);
  })());
});
