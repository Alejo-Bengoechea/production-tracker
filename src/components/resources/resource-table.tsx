"use client";

import { VacationConflict } from "@/components/shared/vacation-conflict";

import { ArrowDown, ArrowUp, ChevronRight, Layers, Link2, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { PriorityIcon, StateIcon } from "@/components/shared/icons";
import { ColorDot, DueDate, EmptyState } from "@/components/shared/misc";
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
import { ENTITY_STATES, PRIORITIES } from "@/db/schema";
import { CHALLENGE_STATE_META, PRIORITY_META } from "@/lib/constants";
import { canEditChallengeDisplayState, CHALLENGE_DISPLAY_STATES } from "@/lib/domain/challenge-state";
import { timeAgo } from "@/lib/domain/dates";
import { isTechnicalRole, TECHNICAL_ROLES } from "@/lib/domain/production-roles";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow } from "@/server/queries/resources";
import { InlineDate, MultiOptionPicker, PriorityPicker, StatePicker, UserPicker } from "./pickers";
import { ProductionAssigneePicker } from "./production-assignee-picker";
import { ProductionStatusPicker } from "./production-status-picker";
import type { ResourceRowsApi } from "./use-resource-rows";

export type TableGroup = "ninguno" | "estado" | "programa" | "prioridad";
type SortKey = "code" | "title" | "status" | "priority" | "program" | "type" | "start" | "due" | "updated";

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
    return {
      program: new Map(lookups.programs.map((p) => [p.id, p])),
      type: new Map(lookups.types.map((t) => [t.id, t])),
    };
  }, [lookups]);

  const sorted = useMemo(() => {
    const STATE_RANK: Record<ResourceRow["state"], number> = { in_production: 0, active: 1, inactive: 2, archived: 3 };
    const value = (r: ResourceRow): string | number => {
      switch (sort.key) {
        case "code": return r.code;
        case "title": return r.title.toLowerCase();
        case "status": return STATE_RANK[r.state];
        case "priority": return PRIORITY_META[r.priority].rank;
        case "program": return maps.program.get(r.programId)?.code ?? "";
        case "type": return [r.typeId, ...r.additionalTypeIds].map((id) => maps.type.get(id)?.name ?? "").join(", ");
        case "start": return r.startDate ?? "9999";
        case "due": return r.dueDate ?? "9999";
        case "updated": return -new Date(r.updatedAt).getTime();
      }
    };
    const closedRank = (r: ResourceRow) => (r.state === "archived" ? 1 : 0);
    return [...api.rows].sort((a, b) => {
      // Ordenando por deadline, lo archivado siempre va al final.
      if (sort.key === "due" && closedRank(a) !== closedRank(b)) return closedRank(a) - closedRank(b);
      const va = value(a);
      const vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : a.code.localeCompare(b.code)) * sort.dir;
    });
  }, [api.rows, sort, maps]);

  const groups = useMemo(() => {
    if (group === "ninguno") return [{ key: "all", label: "", color: "", icon: null as React.ReactNode, rows: sorted }];
    if (group === "estado") {
      return CHALLENGE_DISPLAY_STATES.map((s) => ({
        key: s,
        label: CHALLENGE_STATE_META[s].label,
        color: CHALLENGE_STATE_META[s].color,
        icon: <StateIcon state={s} />,
        rows: sorted.filter((r) => r.state === s),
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
        title="No hay challenges que coincidan"
        description="Ajusta los filtros o crea un nuevo challenge formativo."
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
            <SortHeader sort={sort} onSort={toggleSort} k="title" className="sticky left-9 z-10 w-[360px] min-w-[360px]">Challenge</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="status">Visualización</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort}>Estado de producción</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="priority">Prioridad</SortHeader>
            {lookups.roles.map((role) => (
              <SortHeader sort={sort} onSort={toggleSort} key={role.id}>
                <span className="inline-flex items-center gap-1">
                  <ColorDot color={role.color} /> {role.key}
                </span>
              </SortHeader>
            ))}
            <SortHeader sort={sort} onSort={toggleSort} k="program">Programa</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort}>Flujo de producción</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="type">Tipos</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="start">Inicio</SortHeader>
            <SortHeader sort={sort} onSort={toggleSort} k="due">Deadline</SortHeader>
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
              <Button size="sm" variant="ghost" disabled={api.rows.some((row) => selected.has(row.id) && !canEditChallengeDisplayState(row.state))}>Estado de visualización</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-52" side="top">
              {ENTITY_STATES.map((s) => (
                <DropdownMenuItem key={s} onSelect={() => api.bulk(selection, { state: s })}>
                  <StateIcon state={s} /> {CHALLENGE_STATE_META[s].label}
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
                      .filter((u) => u.active)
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
              ¿Eliminar {selection.length} {selection.length === 1 ? "challenge" : "challenges"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán sus comentarios y dependencias. El historial de actividad se conserva. Esta acción no se puede deshacer.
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

function Row({
  r,
  api,
  lookups,
  today,
  canEdit,
  selected,
  onSelect,
}: {
  r: ResourceRow;
  api: ResourceRowsApi;
  lookups: Lookups;
  today: string;
  canEdit: boolean;
  selected: boolean;
  onSelect: (v: boolean) => void;
}) {
  const closed = r.state === "archived";
  const td = "h-10 border-b px-1 align-middle";
  const sticky = cn("sticky z-[1] transition-colors", selected ? "bg-primary/5" : "bg-background group-hover:bg-subtle");
  const program = lookups.programs.find(({ id }) => id === r.programId);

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
          <VacationConflict conflicts={r.vacationConflicts} />
          {r.blockedBy > 0 && (
            <span title={`Depende de ${r.blockedBy} challenge(s) no entregado(s)`} className="shrink-0 text-warning">
              <Link2 className="size-3.5" />
            </span>
          )}
        </div>
      </td>
      <td className={td}>
        <StatePicker value={r.state} onChange={(v) => api.setState(r.id, v)} disabled={!canEdit} className="w-[150px]" />
      </td>
      <td className={td}>
        <ProductionStatusPicker value={r.productionStatus} disabled={!canEdit || !r.production} onChange={(status) => api.setProductionStatus(r, status)} />
      </td>
      <td className={td}>
        <PriorityPicker value={r.priority} onChange={(v) => api.setPriority(r.id, v)} disabled={!canEdit} className="w-[110px]" />
      </td>
      {lookups.roles.map((role) => {
        const key = role.key;
        const production = r.production;
        return <td key={role.id} className={td}>
          {production && isTechnicalRole(key) ? <ProductionAssigneePicker role={key} users={lookups.users} people={lookups.people}
            userId={production[TECHNICAL_ROLES[key].user]} personId={production[TECHNICAL_ROLES[key].person]}
            disabled={!canEdit} onChange={(assignment) => api.assignProduction(r, key, assignment)} /> :
          <UserPicker
            value={r.assignments[role.id]}
            users={lookups.users}
            role={role}
            onChange={(u) => api.assign(r.id, role.id, u)}
            disabled={!canEdit}
            placeholder="—"
            className="w-[150px]"
          />}
        </td>;
      })}
      <td className={td}>
        <span className="flex w-[150px] items-center gap-2 px-2" title={program?.name}>
          {program && <><ColorDot color={program.color} /> {program.code}</>}
        </span>
      </td>
      <td className={cn(td, "px-2 text-xs")}>{r.workflowName}</td>
      <td className={td}>
        <MultiOptionPicker
          value={[r.typeId, ...r.additionalTypeIds]}
          label="Tipos"
          disabled={!canEdit}
          options={lookups.types.map((t) => ({ value: t.id, label: t.name }))}
          onChange={([typeId, ...additionalTypeIds]) => typeId && api.update(r.id, { typeId, additionalTypeIds })}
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
      <td className={cn(td, "px-2 text-xs text-muted-foreground")}>
        <span suppressHydrationWarning className="whitespace-nowrap">{timeAgo(new Date(r.updatedAt))}</span>
      </td>
    </tr>
  );
}
