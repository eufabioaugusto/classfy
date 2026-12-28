import { licenses, valid, remove } from "./storage.js";

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

async function offlineResponse(url) {
  const match = url.pathname.match(/^\/offline\/video\/([a-f0-9-]+)\/(index.m3u8|[0-9]+\.mp4)$/);
  if (!match) {
    const shell = await caches.open("classfy-offline-shell");
    return await shell.match(url.pathname) || fetch(url);
  }
  const [, id] = match;
  const license = await licenses("get", id);
  if (!valid(license)) {
    if (license) await remove(id);
    return new Response(null, { status: 403 });
  }
  const cache = await caches.open("classfy-video-" + id);
  const response = await cache.match(url.pathname);
  if (!response) return new Response(null, { status: 404 });
  const encrypted = new Uint8Array(await response.arrayBuffer());
  const bytes = await crypto.subtle.decrypt({
    name: "AES-GCM", iv: encrypted.slice(0, 12), additionalData: new TextEncoder().encode(url.pathname),
  }, license.key, encrypted.slice(12));
  return new Response(bytes, {
    headers: { "Content-Type": match[2].endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp4",
      "Cache-Control": "no-store" },
  });
}

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith("/offline/")) return;
  event.respondWith(offlineResponse(url).catch(() => new Response(null, { status: 503 })));
});
