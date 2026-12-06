'use strict';

const scope = self.registration.scope;
const cachePrefix = `interval-shell:${scope}:`;
const cacheName = `${cachePrefix}1`;
const indexUrl = new URL('index.html', scope).href;
const shell = new Set([
  indexUrl,
  ...[
    'style.css', 'core.js', 'storage.js', 'app.js', 'pwa.js', 'manifest.webmanifest',
    'icons/interval-192.png', 'icons/interval-512.png',
  ].map(file => new URL(file, scope).href),
]);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...shell])));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isLaunch = request.mode === 'navigate' && (url.href === scope || url.href === indexUrl);
  if (!isLaunch && !shell.has(url.href)) return;

  // Keep online visits on the latest GitHub Pages version and cache only app files.
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        try {
          const cache = await caches.open(cacheName);
          await cache.put(isLaunch ? indexUrl : request, response.clone());
        } catch {
          // A storage quota or permission failure should not break online use.
        }
      }
      return response;
    } catch {
      const cache = await caches.open(cacheName);
      return (await cache.match(isLaunch ? indexUrl : request)) ?? Response.error();
    }
  })());
});
