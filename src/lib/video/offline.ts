import hlsUrl from "hls.js/dist/hls.min.js?url";
import { videoService } from "./service";
import { devices } from "./devices";

interface License {
  id: string;
  userId: string;
  deviceId: string;
  assetId: string;
  title: string;
  created: number;
  until: number;
  key: CryptoKey;
  project: string;
  publicKey: string;
}

const storagePath = "/offline/storage.js";
const storage = () => import(/* @vite-ignore */ storagePath) as Promise<{
  licenses: { (): Promise<License[]>; (action: "put", value: License): Promise<void> };
  remove: (id: string) => Promise<void>;
  clearDownloads: () => Promise<void>;
}>;

export async function clearDownloads() {
  if (typeof caches !== "undefined" && await caches.has("classfy-offline-shell")) {
    await (await storage()).clearDownloads();
  }
}

export async function checkDownloads(userId: string) {
  if (typeof caches === "undefined" || !await caches.has("classfy-offline-shell")) return;
  const store = await storage();
  const saved = await store.licenses();
  if (!saved.length) return;
  const status = await devices(userId);
  for (const entry of saved) {
    if (entry.userId !== userId || entry.deviceId !== status.current || !status.offlineUntil ||
        entry.until <= Date.now() || entry.until > Date.parse(status.offlineUntil)) {
      await store.remove(entry.id);
    }
  }
}

async function installPlayer() {
  if (!navigator.serviceWorker || !crypto.subtle || !window.indexedDB) {
    throw new Error("Este navegador não oferece suporte a downloads offline.");
  }
  const shell = await caches.open("classfy-offline-shell");
  await shell.addAll(["/offline/index.html", "/offline/player.js", storagePath]);
  const hls = await fetch(hlsUrl);
  if (!hls.ok || !hls.headers.get("content-type")?.includes("javascript")) throw new Error("Player indisponível.");
  await shell.put("/offline/hls.js", hls);
  const registration = await navigator.serviceWorker.register("/offline/worker.js").catch(error => {
    const reason = error instanceof Error ? error.name : "Erro";
    throw new Error("Não foi possível ativar o player offline (" + reason + ").");
  });
  if (!registration.active) {
    const worker = registration.installing || registration.waiting;
    if (!worker) throw new Error("Player indisponível.");
    await new Promise<void>((resolve, reject) => {
      const onState = () => {
        if (worker.state === "activated") resolve();
        if (worker.state === "redundant") reject(new Error("Player indisponível."));
      };
      worker.addEventListener("statechange", onState);
      onState();
    });
  }
}

async function fetchMux(url: URL, signal: AbortSignal) {
  if (url.protocol !== "https:" || !url.hostname.endsWith(".mux.com")) throw new Error("Origem inválida.");
  const response = await fetch(url, { signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("Não foi possível baixar este vídeo.");
  return response;
}

async function saveStream(license: License, url: string, signal: AbortSignal, progress: (value: number) => void) {
  const master = await fetchMux(new URL(url), signal);
  const lines = (await master.text()).trim().split(/\r?\n/);
  const variant = lines.findIndex(line => line.startsWith("#EXT-X-STREAM-INF:"));
  const media = variant < 0 ? master : await fetchMux(new URL(lines[variant + 1], master.url), signal);
  const stream = media.url;
  const playlist = variant < 0 ? lines : (await media.text()).trim().split(/\r?\n/);
  if (!playlist.includes("#EXT-X-ENDLIST") || playlist.some(line => /^#EXT-X-(KEY|BYTERANGE|PART|MEDIA:)/.test(line))) {
    throw new Error("Este vídeo não é compatível com o modo offline.");
  }
  const parts: URL[] = [];
  const addPart = (uri: string) => {
    parts.push(new URL(uri, stream));
    return (parts.length - 1) + ".mp4";
  };
  const manifest = playlist.map(line => {
    if (!line || !line.startsWith("#")) return line ? addPart(line) : line;
    if (line.startsWith("#EXT-X-MAP:")) return line.replace(/URI="([^"]+)"/, (_, uri) => 'URI="' + addPart(uri) + '"');
    return line;
  }).join("\n");
  if (!parts.length || manifest.includes("://") || /token=|BYTERANGE/i.test(manifest)) throw new Error("Vídeo indisponível.");
  const cache = await caches.open("classfy-video-" + license.id);
  const save = async (name: string, bytes: BufferSource) => {
    const path = "/offline/video/" + license.id + "/" + name;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({
      name: "AES-GCM", iv, additionalData: new TextEncoder().encode(path),
    }, license.key, bytes);
    await cache.put(path, new Response(new Blob([iv, encrypted])));
  };
  for (const [index, part] of parts.entries()) {
    const response = await fetchMux(part, signal);
    await save(index + ".mp4", await response.arrayBuffer());
    progress(Math.floor(100 * (index + 1) / parts.length));
  }
  await save("index.m3u8", new TextEncoder().encode(manifest));
}

export async function download(assetId: string, title: string, signal: AbortSignal, progress: (value: number) => void) {
  const { source, offlineUntil, userId, deviceId } = await videoService.requestPlayback(assetId, true);
  const until = Date.parse(offlineUntil);
  if (!userId || !deviceId || !(until > Date.now()) || source.type !== "hls") throw new Error("Download indisponível.");
  await installPlayer();
  const store = await storage().catch(() => { throw new Error("Não foi possível acessar a biblioteca offline."); });
  const license: License = {
    id: crypto.randomUUID(), title, assetId, userId, deviceId, created: Date.now(), until,
    project: import.meta.env.VITE_SUPABASE_URL,
    publicKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    key: await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
  };
  try {
    await saveStream(license, source.url, signal, progress);
    const status = await devices(userId);
    if (signal.aborted || status.current !== deviceId || !status.offlineUntil || Date.parse(status.offlineUntil) < until) {
      throw new Error("Acesso offline indisponível.");
    }
    const previous = (await store.licenses()).filter(entry => entry.assetId === assetId);
    if (signal.aborted) throw new Error("Download interrompido.");
    await store.licenses("put", license);
    for (const old of previous) await store.remove(old.id);
  } catch (error) {
    await store.remove(license.id);
    throw error;
  }
}
