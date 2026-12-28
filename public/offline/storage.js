// Shared by the app, the offline player and its narrowly scoped service worker.
const db = new Promise((resolve, reject) => {
  const request = indexedDB.open("classfy-offline", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("licenses", { keyPath: "id" });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function licenses(action = "getAll", value) {
  const store = (await db).transaction("licenses", action === "getAll" || action === "get" ? "readonly" : "readwrite");
  return new Promise((resolve, reject) => {
    const request = value === undefined ? store.objectStore("licenses")[action]() : store.objectStore("licenses")[action](value);
    store.oncomplete = () => resolve(request.result);
    store.onabort = () => reject(store.error);
  });
}

export function valid(license) {
  return license && Date.now() >= license.created && Date.now() < license.until;
}

export async function remove(id) {
  await licenses("delete", id);
  await caches.delete("classfy-video-" + id);
}

export async function clearDownloads() {
  await licenses("clear");
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith("classfy-video-")).map(name => caches.delete(name)));
}
