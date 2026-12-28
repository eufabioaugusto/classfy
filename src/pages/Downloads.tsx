import { useEffect, useState } from "react";
import { Download, Play, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LibraryLayout, type LibraryFilter } from "@/components/layout/LibraryLayout";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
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
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [confirmClear, setConfirmClear] = useState(false);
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

  const query = search.trim().toLowerCase();
  const filtered = entries.filter(entry =>
    (filter === "all" || (entry.kind ?? "aula") === filter) &&
    (entry.title.toLowerCase().includes(query) || entry.creator?.toLowerCase().includes(query))
  );
  const groups = new Map<string, License[]>();
  for (const entry of filtered) {
    const month = new Date(entry.created).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).replace(" de ", " ");
    groups.set(month, [...(groups.get(month) || []), entry]);
  }

  async function clear() {
    setSelected(null);
    try {
      await (await storage()).clearDownloads();
      setEntries([]);
    } catch {
      setError("Não foi possível limpar os downloads.");
    }
  }

  return (
    <LibraryLayout downloads title="Downloads" icon={Download} search={search} onSearch={setSearch}
      filter={filter} onFilter={setFilter} count={entries.length} onClear={() => setConfirmClear(true)}>
      {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
      {selected && <section className="mb-8 max-w-4xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{selected.title}</h2>
          <Button variant="ghost" size="icon" aria-label="Fechar player" onClick={() => setSelected(null)}><X /></Button>
        </div>
        <UnifiedVideoPlayer key={selected.id} mode="offline" showNoteButton={false}
          content={{ id: selected.id, title: selected.title, content_type: selected.kind ?? "aula",
            file_url: "/offline/video/" + selected.id + "/index.m3u8", duration_seconds: selected.duration,
            thumbnail_url: selected.poster }} />
      </section>}
      {loading && !error && <p role="status">Carregando downloads…</p>}
      {!loading && !filtered.length && <div className="text-center py-20">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Download className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h3 className="text-xl font-semibold mb-2">{entries.length ? "Nenhum resultado encontrado" : "Nenhum vídeo baixado"}</h3>
            <p className="text-muted-foreground mb-4">
              {entries.length ? "Tente outro filtro ou termo de busca." : "No Premium, baixe vídeos pela página da aula para assistir offline."}
            </p>
            {!entries.length && online && <Button asChild><a href="/?mode=explore">Explorar conteúdos</a></Button>}
          </div>
        </div>
      </div>}
      {[...groups].map(([month, items]) => <section key={month} className="mb-8">
        <h2 className="text-lg font-semibold text-foreground mb-4">{month}</h2>
        <div className="space-y-4">
          {items.map(entry => <article key={entry.id} className="flex gap-3 group hover:bg-muted/50 p-2 -mx-2 rounded-lg transition-colors overflow-hidden">
            <button className="flex min-w-0 flex-1 gap-3 text-left" onClick={() => {
              setSelected(entry);
              window.scrollTo({ top: 0 });
            }} aria-label={"Assistir offline: " + entry.title}>
              <span className="relative flex w-32 sm:w-40 aspect-video shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-900">
                {entry.poster && <img className="absolute inset-0 h-full w-full object-cover" src={entry.poster} alt="" />}
                <Play className="relative h-6 w-6 fill-white text-white drop-shadow" />
                {!!entry.duration && <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-xs text-white">{duration(entry.duration)}</span>}
              </span>
              <span className="min-w-0">
                <span className="block break-words text-sm font-medium">{entry.title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{[entry.creator, entry.bytes > 0 && formatSize(entry.bytes)].filter(Boolean).join(" · ")}</span>
                <span className="mt-1 block text-xs text-muted-foreground">Até {new Date(entry.until).toLocaleString("pt-BR", {dateStyle:"short", timeStyle:"short"})}</span>
              </span>
            </button>
            <Button variant="ghost" size="icon" className="shrink-0" aria-label={"Remover " + entry.title}
              onClick={() => void remove(entry.id)}><Trash2 className="h-4 w-4" /></Button>
          </article>)}
        </div>
      </section>)}
      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar todos os downloads?</AlertDialogTitle>
            <AlertDialogDescription>Os vídeos baixados neste navegador serão removidos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={clear}>Limpar downloads</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </LibraryLayout>
  );
}
