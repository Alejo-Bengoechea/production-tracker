"use client";

import {
  Bell,
  FolderKanban,
  History,
  Inbox,
  Layers,
  LayoutDashboard,
  Moon,
  Plus,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusIcon } from "@/components/shared/icons";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { ui, useUi } from "@/lib/ui-store";
import { searchResourcesAction } from "@/server/actions/resources";
import type { Lookups } from "@/server/queries/lookups";

type SearchResult = Awaited<ReturnType<typeof searchResourcesAction>>[number];

const PAGES = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/recursos", label: "Recursos · Tabla", icon: Layers },
  { href: "/recursos?vista=kanban", label: "Recursos · Kanban", icon: Layers },
  { href: "/recursos?vista=calendario", label: "Recursos · Calendario", icon: Layers },
  { href: "/recursos?vista=cronograma", label: "Recursos · Cronograma", icon: Layers },
  { href: "/mi-trabajo", label: "Mi trabajo", icon: Inbox },
  { href: "/equipo", label: "Equipo y carga", icon: Users },
  { href: "/programas", label: "Programas", icon: FolderKanban },
  { href: "/alertas", label: "Alertas y plazos", icon: Bell },
  { href: "/actividad", label: "Historial de actividad", icon: History },
  { href: "/configuracion", label: "Configuración", icon: Settings },
];

export function CommandPalette({ lookups }: { lookups: Lookups }) {
  const open = useUi((s) => s.paletteOpen);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const found = await searchResourcesAction(q);
      if (!cancelled) setResults(found);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const go = (href: string) => {
    ui.setPalette(false);
    setQuery("");
    router.push(href);
  };
  const statusById = new Map(lookups.statuses.map((s) => [s.id, s]));
  const visibleResults = query.trim().length >= 2 ? results : [];

  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => {
        ui.setPalette(o);
        if (!o) setQuery("");
      }}
      title="Buscar"
      description="Busca recursos, programas o navega por la aplicación"
      className="sm:max-w-xl"
    >
      <CommandInput placeholder="Buscar por código, título o código LMS…" value={query} onValueChange={setQuery} />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>Sin resultados.</CommandEmpty>
        {visibleResults.length > 0 && (
          <CommandGroup heading="Recursos">
            {visibleResults.map((r) => {
              const status = statusById.get(r.statusId);
              return (
                <CommandItem key={r.id} value={`${r.code} ${r.title} ${r.externalCode ?? ""}`} onSelect={() => go(`/recursos/${r.id}`)}>
                  {status && <StatusIcon category={status.category} color={status.color} />}
                  <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
                  <span className="truncate">{r.title}</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        <CommandGroup heading="Acciones">
          <CommandItem
            value="nuevo recurso crear"
            onSelect={() => {
              ui.setPalette(false);
              ui.openCreate();
            }}
          >
            <Plus /> Nuevo recurso
            <CommandShortcut>C</CommandShortcut>
          </CommandItem>
          <CommandItem value="cambiar tema oscuro claro" onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            {resolvedTheme === "dark" ? <Sun /> : <Moon />} Cambiar a tema {resolvedTheme === "dark" ? "claro" : "oscuro"}
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Ir a">
          {PAGES.map((p) => (
            <CommandItem key={p.href} value={`ir ${p.label}`} onSelect={() => go(p.href)}>
              <p.icon /> {p.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Programas">
          {lookups.programs.map((p) => (
            <CommandItem key={p.id} value={`programa ${p.code} ${p.name}`} onSelect={() => go(`/programas/${p.id}`)}>
              <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
              <span className="font-mono text-xs text-muted-foreground">{p.code}</span>
              {p.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

/** Atajos globales: Ctrl/⌘+K abre la búsqueda, C crea un recurso. */
export function KeyboardShortcuts() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui.togglePalette();
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "c" && !document.querySelector("[role=dialog]")) {
        e.preventDefault();
        ui.openCreate();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  return null;
}
