"use client";

import {
  Wallet,
  FolderKanban,
  History,
  Inbox,
  Layers,
  LayoutDashboard,
  ListTodo,
  Moon,
  Palmtree,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StateIcon } from "@/components/shared/icons";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { ui, useUi } from "@/lib/ui-store";
import { searchResourcesAction } from "@/server/actions/resources";
import type { Lookups } from "@/server/queries/lookups";

type SearchResult = Awaited<ReturnType<typeof searchResourcesAction>>[number];

const PAGES = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/recursos", label: "Producción · Tracker", icon: Layers },
  { href: "/recursos?vista=tabla", label: "Producción · Tabla", icon: Layers },
  { href: "/recursos?vista=calendario", label: "Producción · Calendario", icon: Layers },
  { href: "/recursos?vista=cronograma", label: "Producción · Gantt", icon: Layers },
  { href: "/mi-trabajo", label: "Mi trabajo", icon: Inbox },
  { href: "/tareas", label: "Tareas", icon: ListTodo },
  { href: "/equipo", label: "Equipo y carga", icon: Users },
  { href: "/vacaciones", label: "Vacaciones", icon: Palmtree },
  { href: "/programas", label: "Productos", icon: FolderKanban },
  { href: "/finanzas", label: "Finanzas", icon: Wallet },
  { href: "/actividad", label: "Historial de actividad", icon: History },
  { href: "/configuracion", label: "Configuración", icon: Settings },
];

export function CommandPalette({ lookups, readOnly }: { lookups: Lookups; readOnly: boolean }) {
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
  const visibleResults = query.trim().length >= 2 ? results : [];

  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => {
        ui.setPalette(o);
        if (!o) setQuery("");
      }}
      title="Buscar"
      description="Busca challenges, programas o navega por la aplicación"
      className="sm:max-w-xl"
    >
      <CommandInput placeholder="Buscar por código, título o código LMS…" value={query} onValueChange={setQuery} />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>Sin resultados.</CommandEmpty>
        {visibleResults.length > 0 && (
          <CommandGroup heading="Challenges">
            {visibleResults.map((r) => (
              <CommandItem key={r.id} value={`${r.code} ${r.title} ${r.externalCode ?? ""}`} onSelect={() => go(`/recursos/${r.id}`)}>
                <StateIcon state={r.state} />
                <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
                <span className="truncate">{r.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!readOnly && <CommandGroup heading="Acciones">
          <CommandItem value="cambiar tema oscuro claro" onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            {resolvedTheme === "dark" ? <Sun /> : <Moon />} Cambiar a tema {resolvedTheme === "dark" ? "claro" : "oscuro"}
          </CommandItem>
        </CommandGroup>}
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

/** Ctrl/⌘+K abre la búsqueda global. */
export function KeyboardShortcuts() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui.togglePalette();
        return;
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  return null;
}
