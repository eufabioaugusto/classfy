import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { devices, type DeviceStatus } from "@/lib/video/devices";
import { clearDownloads } from "@/lib/video/offline";

export function DeviceManager({ blocked = false }: { blocked?: boolean }) {
  const { user } = useAuth();
  const [status, setStatus] = useState<DeviceStatus>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStatus(undefined);
    if (!user) return;
    let active = true;
    devices(user.id).then(result => {
      if (active) setStatus(result);
    }).catch(() => {
      if (active) setError("Não foi possível verificar seus dispositivos.");
    });
    return () => { active = false; };
  }, [user?.id]);

  if (!user || (!blocked && !status?.limit && !error)) return null;
  const update = async (remove?: string) => {
    setBusy(true);
    setError("");
    try {
      const result = await devices(user.id, !remove, remove);
      setStatus(result);
      if (remove && remove === status?.current) await clearDownloads();
      if (!remove && result.allowed) window.location.reload();
    } catch {
      setError("Não foi possível atualizar seus dispositivos. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mx-auto max-w-xl rounded-2xl border bg-card p-5 text-card-foreground" aria-label="Dispositivos">
      <h2 className="text-xl font-bold">{blocked ? "Limite de dispositivos atingido" : "Seus dispositivos"}</h2>
      {status && <>
        <p className="my-3">{status.devices.length} de {status.limit} dispositivos em uso. Cada perfil de navegador conta como um dispositivo.</p>
        {status.devices.map((entry, index) => (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t py-3" key={entry.id}>
            <span>{entry.id === status.current ? "Este dispositivo" : "Dispositivo " + (index + 1)}
              <small className="block">Desde {new Date(entry.since).toLocaleString("pt-BR")}</small>
            </span>
            <button disabled={busy} className="text-sm underline" onClick={() => update(entry.id)}>Remover</button>
          </div>
        ))}
        {!status.current && status.devices.length < status.limit &&
          <button disabled={busy} className="rounded-xl bg-zinc-900 p-3 text-white" onClick={() => update()}>Usar este dispositivo</button>}
        {status.offlineUntil && <a href="/offline/index.html" className="block underline">Meus downloads</a>}
      </>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
