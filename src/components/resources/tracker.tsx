"use client";

import { CalendarDays, GanttChart, Kanban, Table2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";
import { cn } from "cn";
import type { ViewKey } from "@/lib/constants";
import { KANBAN_GROUPS, type KanbanGroup, type ResourceFilters } from "@/lib/filters";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow, StageSegment } from "@/server/queries/resources";
import { FilterBar } from "./filter-bar";
import { OptionPicker } from "./pickers";
import { ResourceBoard } from "./resource-board";
import { ResourceCalendar } from "./resource-calendar";
import { ResourceTable, type TableGroup } from "./resource-table";
import { ResourceTimeline } from "./resource-timeline";
import { useResourceRows } from "./use-resource-rows";

const VIEW_TABS: { value: ViewKey; label: string; icon: typeof Table2 }[] = [
  { value: "tabla", label: "Tabla", icon: Table2 },
  { value: "kanban", label: "Kanban", icon: Kanban },
  { value: "calendario", label: "Calendario", icon: CalendarDays },
  { value: "cronograma", label: "Cronograma", icon: GanttChart },
];

const TABLE_GROUPS: { value: TableGroup; label: string }[] = [
  { value: "ninguno", label: "Sin agrupar" },
  { value: "estado", label: "Estado" },
  { value: "programa", label: "Programa" },
  { value: "prioridad", label: "Prioridad" },
];

export interface TrackerProps {
  lookups: Lookups;
  rows: ResourceRow[];
  stages: StageSegment[];
  filters: ResourceFilters;
  view: ViewKey;
  tableGroup: TableGroup;
  kanbanGroup: KanbanGroup;
  workflowId: string | null;
  month: string;
  timelineStart: string;
  today: string;
  canEdit: boolean;
}

export function Tracker(props: TrackerProps) {
  const { lookups, view, today, canEdit } = props;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const api = useResourceRows(props.rows, lookups);

  const setParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }
      const qs = params.toString();
      startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [router, pathname, searchParams],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b px-3 py-1.5">
        <div role="tablist" aria-label="Vista" className="flex items-center gap-0.5 rounded-lg bg-muted p-0.5">
          {VIEW_TABS.map((tab) => (
            <button
              key={tab.value}
              role="tab"
              aria-selected={view === tab.value}
              onClick={() => setParams({ vista: tab.value === "tabla" ? null : tab.value })}
              className={cn(
                "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                view === tab.value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <tab.icon className="size-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
        {view === "tabla" && (
          <div className="ml-3 flex items-center gap-1 text-xs text-muted-foreground">
            Agrupar:
            <OptionPicker
              value={props.tableGroup}
              options={TABLE_GROUPS}
              onChange={(v) => setParams({ agrupar: v === "ninguno" ? null : v })}
              className="text-xs text-foreground"
            />
          </div>
        )}
        {view === "kanban" && (
          <div className="ml-3 flex items-center gap-1 text-xs text-muted-foreground">
            Columnas por:
            <OptionPicker
              value={props.kanbanGroup}
              options={KANBAN_GROUPS.map((g) => ({ value: g.value, label: g.label }))}
              onChange={(v) => setParams({ agrupar: v })}
              className="text-xs text-foreground"
            />
          </div>
        )}
        {pending && <span className="ml-auto mr-2 size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Cargando" />}
      </div>

      <FilterBar
        lookups={lookups}
        filters={props.filters}
        setParams={setParams}
        queryString={searchParams.toString()}
        total={api.rows.length}
      />

      <div className={cn("min-h-0 flex-1 overflow-auto scrollbar-thin transition-opacity", pending && "opacity-60")}>
        {view === "tabla" && (
          <ResourceTable api={api} lookups={lookups} today={today} canEdit={canEdit} group={props.tableGroup} />
        )}
        {view === "kanban" && (
          <ResourceBoard
            api={api}
            lookups={lookups}
            today={today}
            canEdit={canEdit}
            group={props.kanbanGroup}
            workflowId={props.workflowId}
            onWorkflowChange={(id) => setParams({ flujo: id })}
          />
        )}
        {view === "calendario" && (
          <ResourceCalendar
            api={api}
            lookups={lookups}
            stages={props.stages}
            today={today}
            month={props.month}
            onMonthChange={(m) => setParams({ mes: m })}
            canEdit={canEdit}
          />
        )}
        {view === "cronograma" && (
          <ResourceTimeline
            rows={api.rows}
            stages={props.stages}
            lookups={lookups}
            today={today}
            start={props.timelineStart}
            onStartChange={(s) => setParams({ inicio: s })}
          />
        )}
      </div>
    </div>
  );
}
