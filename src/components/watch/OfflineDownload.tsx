import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import type { License } from "@/lib/video/offlineStorage";
import { download } from "@/lib/video/offline";

export function OfflineDownload({ assetId, title, ...metadata }: { assetId: string; title: string } & Pick<License, "kind" | "creator" | "poster">) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const task = useRef<AbortController>();
  useEffect(() => () => task.current?.abort(), []);

  const save = async () => {
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    setMessage("Preparando download…");
    try {
      await download(assetId, title, controller.signal, value => setMessage("Baixando " + value + "%"), metadata);
      setMessage("Vídeo salvo neste dispositivo.");
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof Error && error.name === "QuotaExceededError") {
        setMessage("Espaço insuficiente neste dispositivo.");
      } else if (error instanceof Error && error.message.startsWith("Não foi possível ativar o player offline")) {
        setMessage(error.message);
      } else {
        setMessage("Download indisponível. Verifique sua conexão e tente novamente.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <button className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm" disabled={busy} onClick={save}>
        <Download size={17} /> Download para assistir offline
      </button>
      <a className="text-sm underline" href="/offline/index.html">Meus downloads</a>
      <span role="status" className="text-sm">{message}</span>
    </div>
  );
}
