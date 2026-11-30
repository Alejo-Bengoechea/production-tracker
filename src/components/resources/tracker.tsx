"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";
import { cn } from "cn";
import type { ViewKey } from "@/lib/constants";
import type { ResourceFilters } from "@/lib/filters";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow } from "@/server/queries/resources";
import { FilterBar } from "./filter-bar";
import { OptionPicker } from "./pickers";
import { ResourceCalendar } from "./resource-calendar";
import { ResourceTable, type TableGroup } from "./resource-table";
import { ResourceTimeline } from "./resource-timeline";
import { useResourceRows } from "./use-resource-rows";
import { ViewTabs } from "./view-tabs";
import { ChallengeTracker } from "@/components/tracker/challenge-tracker";

const TABLE_GROUPS: { value: TableGroup; label: string }[] = [
  { value: "ninguno", label: "Sin agrupar" },
  { value: "estado", label: "Estado" },
  { value: "programa", label: "Programa" },
  { value: "prioridad", label: "Prioridad" },
];

export interface TrackerProps {
  lookups: Lookups;
  rows: ResourceRow[];
  filters: ResourceFilters;
  view: ViewKey;
  tableGroup: TableGroup;
  month: string;
  timelineStart: string;
  today: string;
  canEdit: boolean;
  readOnly: boolean;
}

export function Tracker(props: TrackerProps) {
  const { lookups, view, today, canEdit } = props;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const api = useResourceRows(props.rows);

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
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b px-3 py-1.5">
        <ViewTabs view={view} />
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
        {pending && <span className="ml-auto mr-2 size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Cargando" />}
      </div>

      <FilterBar
        lookups={lookups}
        filters={props.filters}
        setParams={setParams}
        queryString={searchParams.toString()}
        total={api.rows.length}
        readOnly={props.readOnly}
      />

      <div className={cn("min-h-0 min-w-0 flex-1 transition-opacity", view === "cronograma" || view === "tracker" ? "flex flex-col overflow-hidden" : "overflow-auto scrollbar-thin", pending && "opacity-60")}>
        {view === "tracker" && <ChallengeTracker rows={api.rows} clients={lookups.clients} programs={lookups.programs}
          workflows={lookups.workflows} users={lookups.users} people={lookups.people} today={today} canEdit={canEdit}
          canReorder={!Object.values(props.filters).some((value) => Array.isArray(value) ? value.length > 0 : Boolean(value))} />}
        {view === "tabla" && (
          <ResourceTable api={api} lookups={lookups} today={today} canEdit={canEdit} group={props.tableGroup} />
        )}
        {view === "calendario" && (
          <ResourceCalendar
            api={api}
            today={today}
            month={props.month}
            onMonthChange={(m) => setParams({ mes: m })}
            canEdit={canEdit}
          />
        )}
        {view === "cronograma" && (
          <ResourceTimeline
            rows={api.rows}
            today={today}
            start={props.timelineStart}
            onStartChange={(s) => setParams({ inicio: s })}
          />
        )}
      </div>
    </div>
  );
}
