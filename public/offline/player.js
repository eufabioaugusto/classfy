import { licenses, valid, remove } from "./storage.js";

const status = document.querySelector('[role="status"]');
const list = document.querySelector("main");
const empty = "Nenhum vídeo disponível. Conecte-se para baixar ou renovar seus vídeos.";
const unavailable = "Este vídeo está indisponível. Conecte-se para baixar novamente.";

function show(license) {
  const item = document.createElement("article");
  const title = document.createElement("h2");
  title.textContent = license.title;
  const expires = document.createElement("p");
  expires.textContent = "Disponível até " + new Date(license.until).toLocaleString("pt-BR");
  const play = document.createElement("button");
  play.textContent = "Assistir offline";
  const discard = document.createElement("button");
  discard.textContent = "Remover";
  discard.className = "remove";
  let player;
  const close = async () => {
    player?.destroy();
    item.querySelector("video")?.pause();
    item.remove();
    if (!list.children.length) status.textContent = empty;
    await remove(license.id);
  };
  discard.onclick = close;
  setTimeout(close, Math.max(0, license.until - Date.now()));
  play.onclick = async () => {
    if (!await authorized(await licenses("get", license.id))) return close();
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.onerror = () => { status.textContent = unavailable; };
    play.remove();
    item.append(video);
    const source = "/offline/video/" + license.id + "/index.m3u8";
    if (window.Hls?.isSupported()) {
      player = new window.Hls({ enableWorker: false });
      player.on(window.Hls.Events.ERROR, (_, data) => {
        if (data.fatal) status.textContent = unavailable;
      });
      player.loadSource(source);
      player.attachMedia(video);
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = source;
    } else {
      status.textContent = "Seu navegador não suporta este vídeo offline.";
    }
    video.play().catch(() => {});
  };
  item.append(title, expires, play, discard);
  list.append(item);
}

// Validate again when connected. Only a network failure can use the existing offline lease.
async function authorized(license) {
  if (!valid(license)) return false;
  const host = new URL(license.project);
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(host.origin)) return false;
  const session = JSON.parse(localStorage.getItem("sb-" + host.hostname.split(".")[0] + "-auth-token"));
  const key = localStorage.getItem("classfy.device." + license.userId);
  if (session?.user?.id !== license.userId || !session.access_token || !key) return false;
  if (!navigator.onLine) return true;
  let response;
  try {
    response = await fetch(host.origin + "/rest/v1/rpc/classfy_my_devices", {
      method: "POST", cache: "no-store",
      headers: { "Content-Type": "application/json", apikey: license.publicKey,
        Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ p_key: key }),
    });
  } catch {
    return true;
  }
  if (!response.ok) return false;
  const status = await response.json();
  return status.current === license.deviceId && Date.parse(status.offlineUntil) >= license.until;
}

async function refresh() {
  const entries = await licenses();
  for (const license of entries) {
    if (!await authorized(license)) await remove(license.id);
    else show(license);
  }
  status.textContent = list.children.length ? "Vídeos salvos neste dispositivo" : empty;
}
window.addEventListener("online", () => location.reload());
window.addEventListener("storage", event => {
  if (event.key?.endsWith("-auth-token") && !event.newValue) location.reload();
});
refresh().catch(() => { status.textContent = unavailable; });
