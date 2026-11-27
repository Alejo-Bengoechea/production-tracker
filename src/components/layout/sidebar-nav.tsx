"use client";

import {
  Bell,
  Bookmark,
  FolderKanban,
  History,
  Inbox,
  Layers,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Kbd } from "@/components/shared/misc";
import { ui } from "@/lib/ui-store";
import { deleteViewAction } from "@/server/actions/session";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/recursos", label: "Recursos", icon: Layers },
  { href: "/mi-trabajo", label: "Mi trabajo", icon: Inbox },
  { href: "/equipo", label: "Equipo", icon: Users },
  { href: "/programas", label: "Programas", icon: FolderKanban },
  { href: "/alertas", label: "Alertas", icon: Bell },
  { href: "/actividad", label: "Actividad", icon: History },
  { href: "/configuracion", label: "Configuración", icon: Settings },
] as const;

export function SidebarActions() {
  return (
    <div className="flex gap-1.5 px-2 pb-2">
      <button
        type="button"
        onClick={() => ui.setPalette(true)}
        className="flex h-8 flex-1 items-center gap-2 rounded-md border bg-background px-2 text-xs text-muted-foreground shadow-xs transition-colors hover:bg-accent hover:text-foreground"
      >
        <Search className="size-3.5" />
        Buscar…
        <span className="ml-auto flex gap-0.5">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      <button
        type="button"
        onClick={() => ui.openCreate()}
        title="Nuevo recurso (C)"
        aria-label="Nuevo recurso"
        className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

export function SidebarNav({ counts = {} }: { counts?: Record<string, number> }) {
  const pathname = usePathname();
  return <NavLinks counts={counts} pathname={pathname} />;
}

/** Versión sin hooks de URL: sirve como fallback mientras se resuelve la ruta. */
export function NavLinks({
  counts = {},
  pathname,
}: {
  counts?: Record<string, number>;
  pathname: string | null;
}) {
  return (
    <nav className="flex flex-col gap-px px-2 pb-3" aria-label="Principal">
      {NAV.map((item) => {
        const active = !!pathname && (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href));
        const count = counts[item.href];
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "group flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}
          >
            <item.icon className={cn("size-4", active ? "text-foreground" : "text-muted-foreground")} />
            {item.label}
            {!!count && (
              <span
                className={cn(
                  "ml-auto rounded-full px-1.5 text-[10px] font-semibold leading-4 tabular",
                  item.href === "/alertas" ? "bg-danger/12 text-danger" : "bg-muted text-muted-foreground",
                )}
              >
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function SavedViewsNav({ views }: { views: { id: string; name: string; query: string }[] }) {
  return (
    <div className="pb-2">
      <p className="px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Vistas guardadas
      </p>
      {views.length === 0 && (
        <p className="px-2 py-1 text-xs text-muted-foreground/80">
          Guarda filtros desde Recursos para acceder rápido.
        </p>
      )}
      <Suspense fallback={views.map((v) => <SavedViewLink key={v.id} view={v} active={false} />)}>
        <SavedViewLinks views={views} />
      </Suspense>
    </div>
  );
}

function SavedViewLinks({ views }: { views: { id: string; name: string; query: string }[] }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.toString();
  return views.map((v) => (
    <SavedViewLink key={v.id} view={v} active={pathname === "/recursos" && current === v.query} />
  ));
}

function SavedViewLink({ view, active }: { view: { id: string; name: string; query: string }; active: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <div
      className={cn(
        "group flex h-7 items-center rounded-md text-[13px] transition-colors",
        active ? "bg-sidebar-accent text-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60",
        pending && "opacity-50",
      )}
    >
      <Link href={`/recursos?${view.query}`} className="flex min-w-0 flex-1 items-center gap-2.5 px-2">
        <Bookmark className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">{view.name}</span>
      </Link>
      <button
        type="button"
        aria-label={`Eliminar vista ${view.name}`}
        className="mr-1 hidden size-5 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground group-hover:flex"
        onClick={() =>
          startTransition(async () => {
            const res = await deleteViewAction(view.id);
            if (!res.ok) toast.error(res.error);
          })
        }
      >
        <X className="size-3" />
      </button>
    </div>
  );
}
