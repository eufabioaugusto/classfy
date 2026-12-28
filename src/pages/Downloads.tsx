import { useEffect, useState } from "react";
import { ArrowLeft, Download, Play, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UnifiedVideoPlayer } from "@/components/unified/UnifiedVideoPlayer";
import { authorized, storage, type License } from "@/lib/video/offlineStorage";

const formatSize = (bytes: number) => bytes < 1024 * 1024
  ? Math.ceil(bytes / 1024) + " KB"
  : (bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " MB";

function duration(seconds: number) {
  const total = Math.round(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

export function Downloads() {
  const [entries, setEntries] = useState<License[]>([]);
  const [selected, setSelected] = useState<License | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const store = await storage();
      const saved = await store.licenses();
      const available: License[] = [];
      for (const entry of saved) {
        if (await authorized(entry)) available.push(entry);
        else await store.remove(entry.id);
      }
      if (!active) return;
      setEntries(available.sort((a, b) => b.created - a.created));
      setSelected(current => available.find(entry => entry.id === current?.id) ?? null);
      setLoading(false);
      setError("");
    };
    const refresh = () => {
      setOnline(navigator.onLine);
      void load().catch(() => {
        if (active) setError("Não foi possível abrir os downloads neste navegador.");
      });
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key?.endsWith("-auth-token")) refresh();
    };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  async function remove(id: string) {
    if (selected?.id === id) setSelected(null);
    try {
      await (await storage()).remove(id);
      setEntries(items => items.filter(entry => entry.id !== id));
    } catch {
      setError("Não foi possível remover o vídeo. Tente novamente.");
    }
  }

  useEffect(() => {
    const timers = entries.map(entry => window.setTimeout(() => void remove(entry.id), Math.max(0, entry.until - Date.now())));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [entries]);

  const filtered = entries.filter(entry => entry.title.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <a href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <img width="28" height="28" src="/brand/classfy-simbolo-vermelho.svg" alt="" />Classfy
          </a>
          {online ? <a className="flex items-center gap-2 text-sm font-medium" href="/historico">
            <ArrowLeft size={16} /> Histórico
          </a> : <span className="text-sm text-muted-foreground">Offline</span>}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex items-center gap-3">
          <Download className="h-7 w-7 text-primary" />
          <h1 className="text-3xl font-bold tracking-tight">Downloads</h1>
        </div>
        {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
        {selected && <section className="mb-8 max-w-4xl">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{selected.title}</h2>
            <Button variant="ghost" size="icon" aria-label="Fechar player" onClick={() => setSelected(null)}><X /></Button>
          </div>
          <UnifiedVideoPlayer key={selected.id} mode="offline" showNoteButton={false}
            content={{ id: selected.id, title: selected.title, content_type: "aula",
              file_url: "/offline/video/" + selected.id + "/index.m3u8", duration_seconds: selected.duration,
              thumbnail_url: selected.poster }} />
        </section>}
        {loading && !error && <p role="status">Carregando downloads…</p>}
        {!loading && !entries.length && <div className="rounded-xl bg-muted/50 p-6 text-center">
          <h2 className="text-lg font-semibold">Nenhum vídeo salvo neste dispositivo</h2>
          <p className="mt-2 text-sm text-muted-foreground">No Premium, use “Download para assistir offline” na página da aula.</p>
          {online && <Button asChild className="mt-4"><a href="/">Explorar aulas</a></Button>}
        </div>}
        {entries.length > 0 && <div className="grid gap-6 md:grid-cols-[1fr_280px]">
          <div className="relative md:col-start-2 md:row-start-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9 text-base" placeholder="Pesquisar nos downloads…" aria-label="Pesquisar nos downloads"
              value={search} onChange={event => setSearch(event.target.value)} />
          </div>
          <section className="min-w-0 md:col-start-1 md:row-start-1">
            <h2 className="mb-4 text-base font-semibold">Neste dispositivo</h2>
            {!filtered.length && <p role="status">Nenhum vídeo encontrado.</p>}
            {filtered.map(entry => <article key={entry.id} className="flex items-start gap-3 border-b py-4">
              <button className="group flex min-w-0 flex-1 gap-3 text-left" onClick={() => {
                setSelected(entry);
                window.scrollTo({ top: 0 });
              }} aria-label={"Assistir offline: " + entry.title}>
                <span className="relative flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-900 sm:w-40">
                  {entry.poster && <img className="absolute inset-0 h-full w-full object-cover" src={entry.poster} alt="" />}
                  <Play className="relative h-6 w-6 fill-white text-white drop-shadow" />
                  {!!entry.duration && <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-xs text-white">{duration(entry.duration)}</span>}
                </span>
                <span className="min-w-0">
                  <span className="block break-words font-semibold group-hover:underline">{entry.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{entry.bytes > 0 && formatSize(entry.bytes)}</span>
                  <span className="block text-sm text-muted-foreground">Até {new Date(entry.until).toLocaleString("pt-BR", {dateStyle:"short", timeStyle:"short"})}</span>
                </span>
              </button>
              <Button variant="ghost" size="icon" className="shrink-0" aria-label={"Remover " + entry.title}
                onClick={() => void remove(entry.id)}><Trash2 className="h-4 w-4" /></Button>
            </article>)}
          </section>
        </div>}
      </main>
    </div>
  );
}
