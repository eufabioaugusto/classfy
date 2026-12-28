import type { ReactNode } from "react";
import { Filter, Music, Play, Search, Trash2, Video, X, Zap, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const filters = {
  all: { label: "Tudo", icon: Filter },
  aula: { label: "Aulas", icon: Video },
  curso: { label: "Cursos", icon: Play },
  podcast: { label: "Podcasts", icon: Music },
  short: { label: "Shorts", icon: Zap },
  live: { label: "Lives", icon: Video },
};

export type LibraryFilter = keyof typeof filters;

interface LibraryLayoutProps {
  title: string;
  icon: LucideIcon;
  search: string;
  onSearch: (value: string) => void;
  filter: LibraryFilter;
  onFilter: (value: LibraryFilter) => void;
  count: number;
  onClear: () => void;
  downloads?: boolean;
  children: ReactNode;
}

export function LibraryLayout({ title, icon: Icon, search, onSearch, filter, onFilter, count, onClear,
  downloads = false, children }: LibraryLayoutProps) {
  const placeholder = downloads ? "Pesquisar nos downloads..." : "Pesquisar no histórico...";
  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto px-4 py-8 lg:flex-row">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 mb-6">
          <Icon className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold text-foreground">{title}</h1>
        </div>
        <div className="flex gap-2 mb-6 flex-wrap">
          {(Object.keys(filters) as LibraryFilter[]).map(type => {
            const { label, icon: TypeIcon } = filters[type];
            return (
              <Button key={type} variant={filter === type ? "default" : "outline"} size="sm"
                aria-pressed={filter === type} onClick={() => onFilter(type)} className="rounded-full">
                <TypeIcon className="w-4 h-4 mr-1" />{label}
              </Button>
            );
          })}
        </div>
        <div className="lg:hidden mb-5">
          <Input placeholder={placeholder} aria-label={placeholder} value={search} onChange={event => onSearch(event.target.value)} />
        </div>
        {children}
      </div>
      <div className="lg:w-72 flex-shrink-0">
        <div className="sticky top-24 space-y-4">
          <div className="relative hidden lg:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder={placeholder} aria-label={placeholder} value={search}
              onChange={event => onSearch(event.target.value)} className="pl-9 pr-9" />
            {search && <Button variant="ghost" size="icon" aria-label="Limpar busca"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7" onClick={() => onSearch("")}>
              <X className="w-4 h-4" />
            </Button>}
          </div>
          <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-foreground"
            onClick={onClear} disabled={!count}>
            <Trash2 className="w-4 h-4 mr-3" />
            {downloads ? "Limpar todos os downloads" : "Limpar todo o histórico"}
          </Button>
          <div className="pt-4 border-t border-border">
            <p className="text-sm text-muted-foreground">
              {count} {count === 1 ? "item" : "itens"} {downloads ? "nos downloads" : "no histórico"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
