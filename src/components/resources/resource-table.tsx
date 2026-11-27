"use client";

import { ArrowDown, ArrowUp, ChevronRight, Layers, Link2, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { PriorityIcon, StatusIcon, TypeIcon } from "@/components/shared/icons";
import { ColorDot, DueDate, EmptyState, ProgressBar } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PRIORITIES } from "@/db/schema";
import { CLOSED_CATEGORIES, PRIORITY_META } from "@/lib/constants";
import { timeAgo } from "@/lib/domain/dates";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow } from "@/server/queries/resources";
import { InlineDate, OptionPicker, PriorityPicker, StagePicker, StatusPicker, UserPicker } from "./pickers";
import type { ResourceRowsApi } from "./use-resource-rows";

export type TableGroup = "ninguno" | "estado" | "programa" | "prioridad";
type SortKey = "code" | "title" | "status" | "stage" | "priority" | "program" | "type" | "start" | "due" | "progress" | "updated";

export function ResourceTable({
  api,
  lookups,
  today,
  canEdit,
  group,
}: {
  api: ResourceRowsApi;
  lookups: Lookups;
  today: string;
  canEdit: boolean;
  group: TableGroup;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "due", dir: 1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);

  const maps = useMemo(() => {
    const stageIndex = new Map<string, number>();
    for (const w of lookups.workflows) w.stages.forEach((s, i) => stageIndex.set(s.id, i));
    return {
      status: new Map(lookups.statuses.map((s) => [s.id, s])),
      program: new Map(lookups.programs.map((p) => [p.id, p])),
      type: new Map(lookups.types.map((t) => [t.id, t])),
      user: new Map(lookups.users.map((u) => [u.id, u])),
      workflow: new Map(lookups.workflows.map((w) => [w.id, w])),
      project: new Map(lookups.projects.map((p) => [p.id, p])),
      stageIndex,
    };
  }, [lookups]);

  const sorted = useMemo(() => {
    const value = (r: ResourceRow): string | number => {
      switch (sort.key) {
        case "code": return r.code;
        case "title": return r.title.toLowerCase();
        case "status": return maps.status.get(r.statusId)?.sortOrder ?? 99;
        case "stage": return r.currentStageId ? (maps.stageIndex.get(r.currentStageId) ?? 99) : 99;
        case "priority": return PRIORITY_META[r.priority].rank;
        case "program": return maps.program.get(r.programId)?.code ?? "";
        case "type": return maps.type.get(r.typeId)?.name ?? "";
        case "start": return r.startDate ?? "9999";
        case "due": return r.dueDate ?? "9999";
        case "progress": return r.progress;
        case "updated": return -new Date(r.updatedAt).getTime();
      }
    };
    const closedRank = (r: ResourceRow) => (CLOSED_CATEGORIES.includes(r.statusCategory) ? 1 : 0);
    return [...api.rows].sort((a, b) => {
      // Ordenando por deadline, lo cerrado (entregado/cancelado) siempre va al final.
      if (sort.key === "due" && closedRank(a) !== closedRank(b)) return closedRank(a) - closedRank(b);
      const va = value(a);
      const vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : a.code.localeCompare(b.code)) * sort.dir;
    });
  }, [api.rows, sort, maps]);

  const groups = useMemo(() => {
    if (group === "ninguno") return [{ key: "all", label: "", color: "", icon: null as React.ReactNode, rows: sorted }];
    if (group === "estado") {
      return lookups.statuses.map((s) => ({
        key: s.id,
        label: s.name,
        color: s.color,
        icon: <StatusIcon category={s.category} color={s.color} />,
        rows: sorted.filter((r) => r.statusId === s.id),
      }));
    }
    if (group === "prioridad") {
      return PRIORITIES.map((p) => ({
        key: p,
        label: PRIORITY_META[p].label,
        color: PRIORITY_META[p].color,
        icon: <PriorityIcon priority={p} />,
        rows: sorted.filter((r) => r.priority === p),
      }));
    }
    return lookups.programs.map((p) => ({
      key: p.id,
      label: `${p.code} · ${p.name}`,
      color: p.color,
      icon: <ColorDot color={p.color} />,
      rows: sorted.filter((r) => r.programId === p.id),
    }));
  }, [group, sorted, lookups]);

  const visibleIds = api.rows.map((r) => r.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  const selection = [...selected].filter((id) => visibleIds.includes(id));

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  if (!api.rows.length) {
    return (
      <EmptyState
        icon={Layers}
        title="No hay recursos que coincidan"
        description="Ajusta los filtros o crea un nuevo recurso formativo."
      />
    );
  }


  return (
    <div className="relative">
      <table className="w-max min-w-full border-separate border-spacing-0 text-[13px]">
        <thead className="sticky top-0 z-20">
          <tr>
            <th className="sticky left-0 z-10 w-9 border-b bg-subtle px-2">
              <Checkbox
                aria-label="Seleccionar todos"
                checked={allSelected ? true : selection.length ? "indeterminate" : false}
                onCheckedChange={(v) => setSelected(v ? new Set(visibleIds) : new Set())}
              />
            </th>
            <SortHeader sort={sort} onSort={toggleSort} k="title" className="sticky left-9 z-10 w-[360px] min-w-[360px]">Recurso</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="status">Estado</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="stage">Etapa</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="priority">Prioridad</SortHeader>
            {lookups.roles.map((role) => (
              <SortHeader sort={sort} onSort={toggleSort} key={role.id}>
                <span className="inline-flex items-center gap-1">
                  <ColorDot color={role.color} /> {role.key}
                </span>
              </SortHeader>
            ))}
            <SortHeader sort={sort} onSort={toggleSort} k="program">Programa</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="type">Tipo</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="start">Inicio</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="due">Deadline</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="progress">Progreso</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="updated">Actualizado</SortHeader>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            if (group !== "ninguno" && !g.rows.length) return null;
            const isCollapsed = collapsed.has(g.key);
            return (
              <GroupRows key={g.key}>
                {group !== "ninguno" && (
                  <tr>
                    <td colSpan={11 + lookups.roles.length} className="sticky left-0 border-b bg-muted/60 px-2 py-1.5">
                      <button
                        type="button"
                        className="flex items-center gap-2 text-xs font-medium"
                        onClick={() =>
                          setCollapsed((c) => {
                            const n = new Set(c);
                            if (n.has(g.key)) n.delete(g.key);
                            else n.add(g.key);
                            return n;
                          })
                        }
                      >
                        <ChevronRight className={cn("size-3.5 transition-transform", !isCollapsed && "rotate-90")} />
                        {g.icon}
                        {g.label}
                        <span className="text-muted-foreground tabular">{g.rows.length}</span>
                      </button>
                    </td>
                  </tr>
                )}
                {!isCollapsed &&
                  g.rows.map((r) => (
                    <Row
                      key={r.id}
                      r={r}
                      api={api}
                      lookups={lookups}
                      maps={maps}
                      today={today}
                      canEdit={canEdit}
                      selected={selected.has(r.id)}
                      onSelect={(v) =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (v) n.add(r.id);
                          else n.delete(r.id);
                          return n;
                        })
                      }
                    />
                  ))}
              </GroupRows>
            );
          })}
        </tbody>
      </table>

      {selection.length > 0 && canEdit && (
        <div className="sticky bottom-4 left-1/2 z-30 mx-auto mt-4 flex w-fit -translate-x-0 items-center gap-1 rounded-xl border bg-popover p-1.5 shadow-lg">
          <span className="px-2 text-xs font-medium tabular">
            {selection.length} {selection.length === 1 ? "seleccionado" : "seleccionados"}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost">Estado</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-52" side="top">
              {lookups.statuses.map((s) => (
                <DropdownMenuItem key={s.id} onSelect={() => api.bulk(selection, { statusId: s.id })}>
                  <StatusIcon category={s.category} color={s.color} /> {s.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost">Prioridad</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-44" side="top">
              {PRIORITIES.map((p) => (
                <DropdownMenuItem key={p} onSelect={() => api.bulk(selection, { priority: p })}>
                  <PriorityIcon priority={p} /> {PRIORITY_META[p].label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost">Asignar</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-52" side="top">
              {lookups.roles.map((role) => (
                <DropdownMenuSub key={role.id}>
                  <DropdownMenuSubTrigger>
                    <ColorDot color={role.color} /> {role.key} · {role.name}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-72 w-52 overflow-y-auto">
                    <DropdownMenuLabel className="text-xs text-muted-foreground">{role.name}</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => api.bulkAssign(selection, role.id, null)}>
                      <UserAvatar user={null} size="sm" /> Sin asignar
                    </DropdownMenuItem>
                    {lookups.users
                      .filter((u) => u.active && u.access !== "viewer")
                      .sort((a, b) => Number(b.roleId === role.id) - Number(a.roleId === role.id))
                      .map((u) => (
                        <DropdownMenuItem key={u.id} onSelect={() => api.bulkAssign(selection, role.id, u.id)}>
                          <UserAvatar user={u} size="sm" /> {u.name}
                        </DropdownMenuItem>
                      ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 /> Eliminar
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Limpiar selección" onClick={() => setSelected(new Set())}>
            <X />
          </Button>
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Eliminar {selection.length} {selection.length === 1 ? "recurso" : "recursos"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán sus etapas, comentarios y dependencias. El historial de actividad se conserva. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                api.remove(selection);
                setSelected(new Set());
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SortHeader({
  k,
  children,
  className,
  sort,
  onSort,
}: {
  k?: SortKey;
  children: React.ReactNode;
  className?: string;
  sort: { key: SortKey; dir: 1 | -1 };
  onSort: (k: SortKey) => void;
}) {
  return (
    <th className={cn("h-8 whitespace-nowrap border-b bg-subtle px-2 text-left text-xs font-medium text-muted-foreground", className)}>
      {k ? (
        <button type="button" onClick={() => onSort(k)} className="inline-flex items-center gap-1 hover:text-foreground">
          {children}
          {sort.key === k && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
        </button>
      ) : (
        children
      )}
    </th>
  );
}

function GroupRows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

type Maps = {
  status: Map<string, Lookups["statuses"][number]>;
  program: Map<string, Lookups["programs"][number]>;
  type: Map<string, Lookups["types"][number]>;
  user: Map<string, Lookups["users"][number]>;
  workflow: Map<string, Lookups["workflows"][number]>;
  project: Map<string, Lookups["projects"][number]>;
};

function Row({
  r,
  api,
  lookups,
  maps,
  today,
  canEdit,
  selected,
  onSelect,
}: {
  r: ResourceRow;
  api: ResourceRowsApi;
  lookups: Lookups;
  maps: Maps;
  today: string;
  canEdit: boolean;
  selected: boolean;
  onSelect: (v: boolean) => void;
}) {
  const closed = CLOSED_CATEGORIES.includes(r.statusCategory);
  const workflow = maps.workflow.get(r.workflowId);
  const td = "h-10 border-b px-1 align-middle";
  const sticky = cn("sticky z-[1] transition-colors", selected ? "bg-primary/5" : "bg-background group-hover:bg-subtle");

  return (
    <tr className={cn("group", selected ? "bg-primary/5" : "hover:bg-subtle")}>
      <td className={cn(td, sticky, "left-0 px-2")}>
        <Checkbox aria-label={`Seleccionar ${r.code}`} checked={selected} onCheckedChange={(v) => onSelect(!!v)} />
      </td>
      <td className={cn(td, sticky, "left-9 w-[360px] min-w-[360px] max-w-[360px] border-r px-2")}>
        <div className="flex min-w-0 items-center gap-2">
          <span className="w-[92px] shrink-0 truncate font-mono text-[11px] text-muted-foreground" title={r.code}>
            {r.code}
          </span>
          <Link
            href={`/recursos/${r.id}`}
            className={cn("min-w-0 truncate font-medium hover:underline", closed && "text-muted-foreground")}
            title={r.title}
          >
            {r.title}
          </Link>
          {r.blockedBy > 0 && (
            <span title={`Depende de ${r.blockedBy} recurso(s) no entregado(s)`} className="shrink-0 text-warning">
              <Link2 className="size-3.5" />
            </span>
          )}
        </div>
      </td>
      <td className={td}>
        <StatusPicker value={r.statusId} statuses={lookups.statuses} onChange={(v) => api.setStatus(r.id, v)} disabled={!canEdit} className="w-[150px]" />
      </td>
      <td className={td}>
        <StagePicker
          value={r.currentStageId}
          stages={workflow?.stages ?? []}
          onChange={(v) => api.setStage(r.id, v)}
          disabled={!canEdit || closed}
          className="w-[200px]"
        />
      </td>
      <td className={td}>
        <PriorityPicker value={r.priority} onChange={(v) => api.setPriority(r.id, v)} disabled={!canEdit} className="w-[110px]" />
      </td>
      {lookups.roles.map((role) => (
        <td key={role.id} className={td}>
          <UserPicker
            value={r.assignments[role.id]}
            users={lookups.users}
            role={role}
            onChange={(u) => api.assign(r.id, role.id, u)}
            disabled={!canEdit}
            placeholder="—"
            className="w-[150px]"
          />
        </td>
      ))}
      <td className={td}>
        <OptionPicker
          value={r.programId}
          label="Programa"
          disabled={!canEdit}
          options={lookups.programs.map((p) => ({ value: p.id, label: p.code, hint: p.name, icon: <ColorDot color={p.color} /> }))}
          onChange={(v) => v && api.update(r.id, { programId: v }, { projectId: null })}
          className="w-[150px]"
        />
      </td>
      <td className={td}>
        <OptionPicker
          value={r.typeId}
          label="Tipo"
          disabled={!canEdit}
          options={lookups.types.map((t) => ({ value: t.id, label: t.name, icon: <TypeIcon icon={t.icon} /> }))}
          onChange={(v) => v && api.update(r.id, { typeId: v })}
          className="w-[140px]"
        />
      </td>
      <td className={td}>
        <InlineDate value={r.startDate} onChange={(v) => api.update(r.id, { startDate: v })} disabled={!canEdit} ariaLabel="Fecha de inicio" />
      </td>
      <td className={td}>
        <div className="flex items-center gap-1">
          <InlineDate value={r.dueDate} onChange={(v) => api.update(r.id, { dueDate: v })} disabled={!canEdit} ariaLabel="Deadline" />
          <DueDate date={r.dueDate} today={today} closed={closed} className="w-14 text-[11px]" />
        </div>
      </td>
      <td className={cn(td, "px-2")}>
        <div className="flex w-[110px] items-center gap-2">
          <ProgressBar value={r.progress} />
          <span className="w-8 text-right text-[11px] text-muted-foreground tabular">{r.progress}%</span>
        </div>
      </td>
      <td className={cn(td, "px-2 text-xs text-muted-foreground")}>
        <span suppressHydrationWarning className="whitespace-nowrap">{timeAgo(new Date(r.updatedAt))}</span>
      </td>
    </tr>
  );
}
