// Keep the worker self-contained. Module imports can lose authentication on protected previews.
const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("classfy-offline", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("licenses", { keyPath: "id" });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function licenseFor(id) {
  const store = (await database).transaction("licenses").objectStore("licenses");
  const request = store.get(id);
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

async function offlineResponse(url) {
  const match = url.pathname.match(/^\/offline\/video\/([a-f0-9-]+)\/(index.m3u8|[0-9]+\.mp4)$/);
  if (!match) {
    const shell = await caches.open("classfy-offline-shell");
    return await shell.match(url.pathname) || fetch(url);
  }
  const [, id] = match;
  const license = await licenseFor(id);
  if (!license || Date.now() < license.created || Date.now() >= license.until) {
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
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/offline/") && !url.pathname.startsWith("/assets/") && !url.pathname.startsWith("/brand/")) return;
  event.respondWith(offlineResponse(url).catch(() => new Response(null, { status: 503 })));
});
