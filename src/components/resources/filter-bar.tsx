"use client";

import {
  Bookmark,
  CalendarRange,
  Download,
  ListFilter,
  Search,
  X,
} from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { PriorityIcon, StateIcon, TypeIcon } from "@/components/shared/icons";
import { ColorDot } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { CHALLENGE_STATUSES, PRIORITIES } from "@/db/schema";
import { CHALLENGE_STATUS_META } from "@/lib/domain/challenge-pipeline";
import { CHALLENGE_STATE_META, PRIORITY_META } from "@/lib/constants";
import { CHALLENGE_DISPLAY_STATES } from "@/lib/domain/challenge-state";
import { formatDate } from "@/lib/domain/dates";
import { DUE_FILTERS, FILTER_PARAM, type ResourceFilters } from "@/lib/filters";
import { saveViewAction } from "@/server/actions/session";
import type { Lookups } from "@/server/queries/lookups";

type ListKey = "states" | "productionStatuses" | "workflows" | "assignees" | "programs" | "clients" | "types" | "priorities" | "projects";

interface FilterOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
}

export function FilterBar({
  lookups,
  filters,
  setParams,
  queryString,
  total,
  readOnly,
}: {
  lookups: Lookups;
  filters: ResourceFilters;
  setParams: (updates: Record<string, string | null>) => void;
  queryString: string;
  total: number;
  readOnly: boolean;
}) {
  const [q, setQ] = useState(filters.q ?? "");
  const [prevQ, setPrevQ] = useState(filters.q);
  const [focused, setFocused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(null);

  // Si la URL cambia desde fuera (vista guardada, limpiar…), sincronizamos el campo.
  if (filters.q !== prevQ) {
    setPrevQ(filters.q);
    if (!focused) setQ(filters.q ?? "");
  }

  // Búsqueda con debounce: actualiza la URL al dejar de escribir.
  function onSearch(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setParams({ [FILTER_PARAM.q]: value.trim() || null }), 250);
  }

  const options: Record<ListKey, { label: string; items: FilterOption[] }> = {
    productionStatuses: {
      label: "Estado de producción",
      items: CHALLENGE_STATUSES.map((value) => ({ value, label: CHALLENGE_STATUS_META[value].label })),
    },
    workflows: {
      label: "Flujo de producción",
      items: lookups.workflows.map(({ id, name }) => ({ value: id, label: name })),
    },
    states: {
      label: "Visualización",
      items: CHALLENGE_DISPLAY_STATES.map((s) => ({ value: s, label: CHALLENGE_STATE_META[s].label, icon: <StateIcon state={s} /> })),
    },
    assignees: {
      label: "Responsable",
      items: [...lookups.users, ...lookups.people]
        .filter((u) => u.active)
        .map((u) => ({ value: u.id, label: u.name, icon: <UserAvatar user={u} size="xs" /> })),
    },
    clients: {
      label: "Cliente",
      items: lookups.clients.map((c) => ({ value: c.id, label: `${c.name} (${c.code})`, icon: <ColorDot color={c.color} /> })),
    },
    programs: {
      label: "Programa",
      items: lookups.programs.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}`, icon: <ColorDot color={p.color} /> })),
    },
    projects: {
      label: "Journey",
      items: lookups.projects
        .filter((p) => !filters.programs.length || filters.programs.includes(p.programId))
        .map((p) => ({
          value: p.id,
          label: `${lookups.programs.find((x) => x.id === p.programId)?.code ?? ""}/${p.code} · ${p.name}`,
        })),
    },
    types: {
      label: "Tipo",
      items: lookups.types.map((t) => ({ value: t.id, label: t.name, icon: <TypeIcon icon={t.icon} /> })),
    },
    priorities: {
      label: "Prioridad",
      items: PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon priority={p} /> })),
    },
  };

  function toggle(key: ListKey, value: string) {
    const current = filters[key] as string[];
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    setParams({ [FILTER_PARAM[key]]: next.length ? next.join(",") : null });
  }

  const chips = (Object.keys(options) as ListKey[]).filter((k) => (filters[k] as string[]).length);
  const hasFilters =
    chips.length > 0 || !!filters.q || !!filters.due || !!filters.from || !!filters.to || filters.hideClosed;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-background px-4 py-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Buscar código, título, LMS…"
          className="h-7 w-56 pl-7 text-[13px]"
          aria-label="Buscar challenges"
        />
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <ListFilter /> Filtrar
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-52" align="start">
          {(Object.keys(options) as ListKey[]).map((key) => (
            <DropdownMenuSub key={key}>
              <DropdownMenuSubTrigger>
                {options[key].label}
                {(filters[key] as string[]).length > 0 && (
                  <span className="ml-auto rounded bg-primary/10 px-1 text-[10px] font-semibold text-primary">
                    {(filters[key] as string[]).length}
                  </span>
                )}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 w-64 overflow-y-auto">
                {options[key].items.length === 0 && (
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">Sin opciones</p>
                )}
                {options[key].items.map((item) => (
                  <DropdownMenuCheckboxItem
                    key={item.value}
                    checked={(filters[key] as string[]).includes(item.value)}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={() => toggle(key, item.value)}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              Plazo
              {filters.due && <span className="ml-auto size-1.5 rounded-full bg-primary" />}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-48">
              {DUE_FILTERS.map((d) => (
                <DropdownMenuCheckboxItem
                  key={d.value}
                  checked={filters.due === d.value}
                  onCheckedChange={() => setParams({ [FILTER_PARAM.due]: filters.due === d.value ? null : d.value })}
                >
                  {d.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>

      <DateRangeFilter filters={filters} setParams={setParams} />

      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Switch
          size="sm"
          checked={filters.hideClosed}
          onCheckedChange={(v) => setParams({ [FILTER_PARAM.hideClosed]: v ? "ocultar" : null })}
        />
        Ocultar cerrados
      </label>

      {chips.map((key) => {
        const selected = (filters[key] as string[])
          .map((v) => options[key].items.find((i) => i.value === v)?.label ?? v)
          .join(", ");
        return (
          <FilterChip key={key} label={options[key].label} value={selected} onClear={() => setParams({ [FILTER_PARAM[key]]: null })} />
        );
      })}
      {filters.due && (
        <FilterChip
          label="Plazo"
          value={DUE_FILTERS.find((d) => d.value === filters.due)?.label ?? filters.due}
          onClear={() => setParams({ [FILTER_PARAM.due]: null })}
        />
      )}

      {hasFilters && (
        <button
          type="button"
          className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          onClick={() => {
            setQ("");
            setParams(Object.fromEntries(Object.values(FILTER_PARAM).map((p) => [p, null])));
          }}
        >
          Limpiar
        </button>
      )}

      <div className="ml-auto flex items-center gap-2">
        <span className="text-xs text-muted-foreground tabular">
          {total} {total === 1 ? "challenge" : "challenges"}
        </span>
        {!readOnly && <SaveViewButton queryString={queryString} />}
        <Button variant="ghost" size="sm" asChild>
          <a href={`/api/export?${queryString}`} download>
            <Download /> CSV
          </a>
        </Button>
      </div>
    </div>
  );
}

function FilterChip({ label, value, onClear }: { label: string; value: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-7 max-w-72 items-center gap-1 rounded-md border bg-subtle pl-2 text-xs">
      <span className="text-muted-foreground">{label}:</span>
      <span className="truncate font-medium">{value}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={`Quitar filtro ${label}`}
        className="flex h-full items-center px-1.5 text-muted-foreground hover:text-foreground"
      >
        <X className="size-3" />
      </button>
    </span>
  );
}

function DateRangeFilter({
  filters,
  setParams,
}: {
  filters: ResourceFilters;
  setParams: (updates: Record<string, string | null>) => void;
}) {
  const active = !!(filters.from || filters.to);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn(active && "border-primary/40 text-primary")}>
          <CalendarRange />
          {active
            ? `${filters.from ? formatDate(filters.from) : "…"} – ${filters.to ? formatDate(filters.to) : "…"}`
            : "Deadline"}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64" align="start">
        <p className="mb-2 text-xs font-medium">Deadline entre</p>
        <div className="grid gap-2">
          <Input
            type="date"
            value={filters.from ?? ""}
            onChange={(e) => setParams({ [FILTER_PARAM.from]: e.target.value || null })}
            aria-label="Desde"
          />
          <Input
            type="date"
            value={filters.to ?? ""}
            onChange={(e) => setParams({ [FILTER_PARAM.to]: e.target.value || null })}
            aria-label="Hasta"
          />
          {active && (
            <Button variant="ghost" size="sm" onClick={() => setParams({ [FILTER_PARAM.from]: null, [FILTER_PARAM.to]: null })}>
              Quitar rango
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SaveViewButton({ queryString }: { queryString: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <Popover open={open} onOpenChange={(next) => {
      setOpen(next);
      if (!next) setName("");
    }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <Bookmark /> Guardar vista
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64" align="end">
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const res = await saveViewAction(name, queryString);
              if (!res.ok) return void toast.error(res.error);
              toast.success("Vista guardada en la barra lateral");
              setName("");
              setOpen(false);
            });
          }}
        >
          <p className="text-xs font-medium">Guardar filtros y vista actuales</p>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la vista" />
          <Button size="sm" type="submit" disabled={pending || !name.trim()}>
            Guardar
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
