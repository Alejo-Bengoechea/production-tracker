"use client";

import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { StatusIcon } from "@/components/shared/icons";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { CLOSED_CATEGORIES } from "@/lib/constants";
import { fromISODate, toISODate } from "@/lib/domain/dates";
import { ui } from "@/lib/ui-store";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow, StageSegment } from "@/server/queries/resources";
import type { ResourceRowsApi } from "./use-resource-rows";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MAX_VISIBLE = 4;

type CalendarEvent =
  | { kind: "due"; date: string; row: ResourceRow }
  | { kind: "stage"; date: string; row: ResourceRow; stage: StageSegment };

export function ResourceCalendar({
  api,
  lookups,
  stages,
  today,
  month,
  onMonthChange,
  canEdit,
}: {
  api: ResourceRowsApi;
  lookups: Lookups;
  stages: StageSegment[];
  today: string;
  month: string;
  onMonthChange: (month: string) => void;
  canEdit: boolean;
}) {
  const [showStages, setShowStages] = useState(false);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const monthDate = fromISODate(`${month}-01`);
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 }),
  });

  const events = useMemo(() => {
    const byDay = new Map<string, CalendarEvent[]>();
    const push = (e: CalendarEvent) => byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
    const rowById = new Map(api.rows.map((r) => [r.id, r]));
    for (const r of api.rows) if (r.dueDate) push({ kind: "due", date: r.dueDate, row: r });
    if (showStages) {
      for (const s of stages) {
        const row = rowById.get(s.resourceId);
        if (row && s.plannedEnd && (s.state === "pending" || s.state === "in_progress") && !CLOSED_CATEGORIES.includes(row.statusCategory)) {
          push({ kind: "stage", date: s.plannedEnd, row, stage: s });
        }
      }
    }
    return byDay;
  }, [api.rows, stages, showStages]);

  const statusById = new Map(lookups.statuses.map((s) => [s.id, s]));
  const shift = (n: number) => onMonthChange(format(addMonths(monthDate, n), "yyyy-MM"));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-2">
        <h2 className="min-w-40 text-base font-semibold capitalize">{format(monthDate, "MMMM yyyy", { locale: es })}</h2>
        <Button size="icon-sm" variant="outline" aria-label="Mes anterior" onClick={() => shift(-1)}>
          <ChevronLeft />
        </Button>
        <Button size="sm" variant="outline" onClick={() => onMonthChange(today.slice(0, 7))}>
          Hoy
        </Button>
        <Button size="icon-sm" variant="outline" aria-label="Mes siguiente" onClick={() => shift(1)}>
          <ChevronRight />
        </Button>
        <label className="ml-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Switch size="sm" checked={showStages} onCheckedChange={setShowStages} />
          Mostrar fin de etapas
        </label>
        <p className="ml-auto text-xs text-muted-foreground">
          {canEdit ? "Arrastra un recurso a otro día para cambiar su deadline." : "Vista de deadlines."}
        </p>
      </div>
      <div className="grid grid-cols-7 border-y bg-subtle text-xs font-medium text-muted-foreground">
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-2 py-1.5">
            {d}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7 overflow-y-auto">
        {days.map((day) => {
          const iso = toISODate(day);
          const list = (events.get(iso) ?? []).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "due" ? -1 : 1));
          const isToday = iso === today;
          const weekend = day.getDay() === 0 || day.getDay() === 6;
          return (
            <div
              key={iso}
              className={cn(
                "group/day flex min-h-28 flex-col gap-1 border-b border-r p-1.5",
                !isSameMonth(day, monthDate) && "bg-muted/30",
                weekend && "bg-muted/20",
                dragOver === iso && "bg-primary/8 ring-2 ring-inset ring-primary/30",
              )}
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                setDragOver(iso);
              }}
              onDragLeave={() => setDragOver((d) => (d === iso ? null : d))}
              onDrop={(e) => {
                setDragOver(null);
                const id = e.dataTransfer.getData("text/resource-id");
                const row = api.rows.find((r) => r.id === id);
                if (row && row.dueDate !== iso) api.update(id, { dueDate: iso });
              }}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-xs tabular",
                    isToday ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground",
                  )}
                >
                  {format(day, "d")}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    aria-label={`Nuevo recurso con deadline ${iso}`}
                    onClick={() => ui.openCreate({ dueDate: iso })}
                    className="hidden size-5 items-center justify-center rounded text-muted-foreground hover:bg-accent group-hover/day:flex"
                  >
                    <Plus className="size-3" />
                  </button>
                )}
              </div>
              {list.slice(0, MAX_VISIBLE).map((e) => (
                <EventChip key={`${e.kind}:${e.row.id}:${e.kind === "stage" ? e.stage.id : ""}`} event={e} today={today} status={statusById.get(e.row.statusId)} draggable={canEdit && e.kind === "due"} />
              ))}
              {list.length > MAX_VISIBLE && (
                <Popover>
                  <PopoverTrigger className="rounded px-1.5 text-left text-[11px] font-medium text-muted-foreground hover:bg-accent">
                    +{list.length - MAX_VISIBLE} más
                  </PopoverTrigger>
                  <PopoverContent className="grid w-72 gap-1 p-2">
                    <p className="px-1 pb-1 text-xs font-medium capitalize">{format(day, "EEEE d MMMM", { locale: es })}</p>
                    {list.map((e) => (
                      <EventChip key={`p:${e.kind}:${e.row.id}:${e.kind === "stage" ? e.stage.id : ""}`} event={e} today={today} status={statusById.get(e.row.statusId)} draggable={false} />
                    ))}
                  </PopoverContent>
                </Popover>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EventChip({
  event,
  today,
  status,
  draggable,
}: {
  event: CalendarEvent;
  today: string;
  status: Lookups["statuses"][number] | undefined;
  draggable: boolean;
}) {
  const { row } = event;
  const closed = CLOSED_CATEGORIES.includes(row.statusCategory);
  const overdue = !closed && event.date < today;
  if (event.kind === "stage") {
    return (
      <Link
        href={`/recursos/${row.id}`}
        title={`${event.stage.name} · ${row.code} ${row.title}`}
        className="flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent"
      >
        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: event.stage.color }} />
        <span className="truncate">
          {event.stage.name} · <span className="font-mono">{row.code}</span>
        </span>
      </Link>
    );
  }
  return (
    <Link
      href={`/recursos/${row.id}`}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/resource-id", row.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      title={`${row.code} · ${row.title}`}
      className={cn(
        "flex items-center gap-1.5 truncate rounded-md border bg-card px-1.5 py-1 text-[11px] shadow-xs transition-colors hover:border-foreground/20",
        overdue && "border-danger/30 bg-danger/5",
        closed && "opacity-60",
        draggable && "cursor-grab",
      )}
    >
      {status && <StatusIcon category={status.category} color={status.color} className="size-3" />}
      <span className={cn("truncate font-medium", closed && "line-through")}>{row.title}</span>
    </Link>
  );
}
