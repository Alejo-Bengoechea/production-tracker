"use client";

import { Link2, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { PriorityIcon, StatusIcon, TypeIcon } from "@/components/shared/icons";
import { ColorDot, DueDate, ProgressBar } from "@/components/shared/misc";
import { AvatarStack } from "@/components/shared/user-avatar";
import { PRIORITIES, type Priority } from "@/db/schema";
import { CLOSED_CATEGORIES, PRIORITY_META } from "@/lib/constants";
import type { KanbanGroup } from "@/lib/filters";
import { ui } from "@/lib/ui-store";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow } from "@/server/queries/resources";
import { OptionPicker } from "./pickers";
import type { ResourceRowsApi } from "./use-resource-rows";

interface Column {
  key: string;
  label: string;
  icon: React.ReactNode;
  rows: ResourceRow[];
  onDrop?: (id: string) => void;
  createDefaults?: Parameters<typeof ui.openCreate>[0];
}

export function ResourceBoard({
  api,
  lookups,
  today,
  canEdit,
  group,
  workflowId,
  onWorkflowChange,
}: {
  api: ResourceRowsApi;
  lookups: Lookups;
  today: string;
  canEdit: boolean;
  group: KanbanGroup;
  workflowId: string | null;
  onWorkflowChange: (id: string) => void;
}) {
  const workflow =
    lookups.workflows.find((w) => w.id === workflowId) ??
    lookups.workflows.find((w) => w.isDefault) ??
    lookups.workflows[0];

  const columns: Column[] = useMemo(() => {
    const rows = api.rows;
    switch (group) {
      case "estado":
        return lookups.statuses.map((s) => ({
          key: s.id,
          label: s.name,
          icon: <StatusIcon category={s.category} color={s.color} />,
          rows: rows.filter((r) => r.statusId === s.id),
          onDrop: (id) => api.setStatus(id, s.id),
          createDefaults: { statusId: s.id },
        }));
      case "etapa": {
        const inWorkflow = rows.filter((r) => r.workflowId === workflow?.id);
        return (workflow?.stages ?? []).map((st, i) => ({
          key: st.id,
          label: st.name,
          icon: (
            <span className="flex size-4 items-center justify-center rounded text-[10px] font-semibold text-white" style={{ backgroundColor: st.color }}>
              {i + 1}
            </span>
          ),
          rows: inWorkflow.filter((r) => r.currentStageId === st.id),
          onDrop: (id) => api.setStage(id, st.id),
        }));
      }
      case "prioridad":
        return PRIORITIES.map((p) => ({
          key: p,
          label: PRIORITY_META[p].label,
          icon: <PriorityIcon priority={p} />,
          rows: rows.filter((r) => r.priority === p),
          onDrop: (id) => api.setPriority(id, p as Priority),
          createDefaults: { priority: p },
        }));
      case "programa":
        return lookups.programs
          .map((p) => ({
            key: p.id,
            label: `${p.code} · ${p.name}`,
            icon: <ColorDot color={p.color} />,
            rows: rows.filter((r) => r.programId === p.id),
            createDefaults: { programId: p.id },
          }))
          .filter((c) => c.rows.length > 0);
    }
  }, [api, group, lookups, workflow]);

  return (
    <div className="flex h-full flex-col">
      {group === "etapa" && (
        <div className="flex items-center gap-2 px-4 pt-3 text-xs text-muted-foreground">
          Flujo:
          <OptionPicker
            value={workflow?.id ?? null}
            options={lookups.workflows.map((w) => ({ value: w.id, label: w.name, hint: `${w.stages.length} etapas` }))}
            onChange={(v) => v && onWorkflowChange(v)}
            className="border bg-background text-xs"
          />
          <span>Arrastra una tarjeta para avanzar o retroceder de etapa.</span>
        </div>
      )}
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4 scrollbar-thin">
        {columns.map((col) => (
          <BoardColumn key={col.key} column={col} lookups={lookups} today={today} canEdit={canEdit} group={group} />
        ))}
      </div>
    </div>
  );
}

function BoardColumn({
  column,
  lookups,
  today,
  canEdit,
  group,
}: {
  column: Column;
  lookups: Lookups;
  today: string;
  canEdit: boolean;
  group: KanbanGroup;
}) {
  const [over, setOver] = useState(false);
  const droppable = canEdit && !!column.onDrop;
  const hours = column.rows.reduce((s, r) => s + r.estimatedHours, 0);

  return (
    <section
      aria-label={column.label}
      className={cn(
        "flex w-[272px] shrink-0 flex-col rounded-xl bg-muted/50 transition-colors",
        over && "bg-primary/8 ring-2 ring-primary/30",
      )}
      onDragOver={(e) => {
        if (!droppable) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        if (!droppable) return;
        const id = e.dataTransfer.getData("text/resource-id");
        if (id && !column.rows.some((r) => r.id === id)) column.onDrop!(id);
      }}
    >
      <header className="flex h-10 items-center gap-2 px-3">
        {column.icon}
        <h3 className="truncate text-[13px] font-medium">{column.label}</h3>
        <span className="text-xs text-muted-foreground tabular">{column.rows.length}</span>
        {hours > 0 && <span className="text-[11px] text-muted-foreground/80 tabular">· {Math.round(hours)} h</span>}
        {canEdit && column.createDefaults && (
          <button
            type="button"
            aria-label={`Nuevo recurso en ${column.label}`}
            onClick={() => ui.openCreate(column.createDefaults)}
            className="ml-auto flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <Plus className="size-3.5" />
          </button>
        )}
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 scrollbar-thin">
        {column.rows.map((r) => (
          <BoardCard key={r.id} r={r} lookups={lookups} today={today} draggable={canEdit} group={group} />
        ))}
        {column.rows.length === 0 && (
          <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
            {droppable ? "Suelta aquí" : "Sin recursos"}
          </p>
        )}
      </div>
    </section>
  );
}

function BoardCard({
  r,
  lookups,
  today,
  draggable,
  group,
}: {
  r: ResourceRow;
  lookups: Lookups;
  today: string;
  draggable: boolean;
  group: KanbanGroup;
}) {
  const [dragging, setDragging] = useState(false);
  const type = lookups.types.find((t) => t.id === r.typeId);
  const program = lookups.programs.find((p) => p.id === r.programId);
  const status = lookups.statuses.find((s) => s.id === r.statusId);
  const stage = lookups.workflows.find((w) => w.id === r.workflowId)?.stages.find((s) => s.id === r.currentStageId);
  const closed = CLOSED_CATEGORIES.includes(r.statusCategory);
  const users = lookups.roles.map((role) => lookups.users.find((u) => u.id === r.assignments[role.id]));

  return (
    <article
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/resource-id", r.id);
        e.dataTransfer.effectAllowed = "move";
        setDragging(true);
      }}
      onDragEnd={() => setDragging(false)}
      className={cn(
        "group rounded-lg border bg-card p-3 shadow-xs transition-shadow hover:shadow-sm",
        draggable && "cursor-grab active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      <div className="mb-1 flex items-center gap-1.5">
        {status && group !== "estado" && <StatusIcon category={status.category} color={status.color} />}
        <span className="font-mono text-[11px] text-muted-foreground">{r.code}</span>
        {r.blockedBy > 0 && <Link2 className="size-3 text-warning" aria-label="Con dependencias pendientes" />}
        <span className="ml-auto">{group !== "prioridad" && <PriorityIcon priority={r.priority} />}</span>
      </div>
      <Link
        href={`/recursos/${r.id}`}
        draggable={false}
        className={cn("line-clamp-2 text-[13px] font-medium leading-snug hover:underline", closed && "text-muted-foreground")}
      >
        {r.title}
      </Link>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <TypeIcon icon={type?.icon} className="size-3" />
        <span className="truncate">{type?.name}</span>
        {group !== "programa" && program && (
          <>
            <span>·</span>
            <span className="font-medium" style={{ color: program.color }}>
              {program.code}
            </span>
          </>
        )}
        {group !== "etapa" && stage && !closed && (
          <>
            <span>·</span>
            <span className="truncate">{stage.name}</span>
          </>
        )}
      </div>
      {!closed && r.stagesTotal > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <ProgressBar value={r.progress} className="h-1" />
          <span className="text-[10px] text-muted-foreground tabular">
            {r.stagesDone}/{r.stagesTotal}
          </span>
        </div>
      )}
      <div className="mt-2 flex items-center justify-between">
        <DueDate date={r.dueDate} today={today} closed={closed} className="text-[11px]" />
        <AvatarStack users={users} size="sm" />
      </div>
    </article>
  );
}
