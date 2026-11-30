"use client";

import { VacationConflict } from "@/components/shared/vacation-conflict";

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
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { StateIcon } from "@/components/shared/icons";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fromISODate, toISODate } from "@/lib/domain/dates";
import { CHALLENGE_STATUS_META } from "@/lib/domain/challenge-pipeline";
import type { ResourceRow } from "@/server/queries/resources";
import type { ResourceRowsApi } from "./use-resource-rows";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MAX_VISIBLE = 4;

type CalendarEvent = { date: string | null; row: ResourceRow };

export function ResourceCalendar({
  api,
  today,
  month,
  onMonthChange,
  canEdit,
}: {
  api: ResourceRowsApi;
  today: string;
  month: string;
  onMonthChange: (month: string) => void;
  canEdit: boolean;
}) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const monthDate = fromISODate(`${month}-01`);
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 }),
  });

  const events = useMemo(() => {
    const byDay = new Map<string, CalendarEvent[]>();
    for (const row of api.rows) {
      if (row.dueDate) byDay.set(row.dueDate, [...(byDay.get(row.dueDate) ?? []), { date: row.dueDate, row }]);
    }
    return byDay;
  }, [api.rows]);

  const shift = (n: number) => onMonthChange(format(addMonths(monthDate, n), "yyyy-MM"));
  const unscheduled = api.rows.filter((row) => !row.dueDate);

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
        {unscheduled.length > 0 && <Popover>
          <PopoverTrigger asChild><Button size="sm" variant="outline">Sin fecha · {unscheduled.length}</Button></PopoverTrigger>
          <PopoverContent className="grid max-h-72 w-80 gap-1 overflow-auto p-2">
            {unscheduled.map((row) => <EventChip key={row.id} event={{ date: null, row }} today={today} draggable={canEdit} />)}
          </PopoverContent>
        </Popover>}
        <p className="ml-auto text-xs text-muted-foreground">
          {canEdit ? "Arrastra un challenge a otro día para cambiar su deadline." : "Vista de deadlines."}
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
          const list = events.get(iso) ?? [];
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
              </div>
              {list.slice(0, MAX_VISIBLE).map((e) => (
                <EventChip key={e.row.id} event={e} today={today} draggable={canEdit} />
              ))}
              {list.length > MAX_VISIBLE && (
                <Popover>
                  <PopoverTrigger className="rounded px-1.5 text-left text-[11px] font-medium text-muted-foreground hover:bg-accent">
                    +{list.length - MAX_VISIBLE} más
                  </PopoverTrigger>
                  <PopoverContent className="grid w-72 gap-1 p-2">
                    <p className="px-1 pb-1 text-xs font-medium capitalize">{format(day, "EEEE d MMMM", { locale: es })}</p>
                    {list.map((e) => (
                      <EventChip key={`p:${e.row.id}`} event={e} today={today} draggable={false} />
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

function EventChip({ event, today, draggable }: { event: CalendarEvent; today: string; draggable: boolean }) {
  const { row } = event;
  const closed = row.state === "archived";
  const overdue = !closed && event.date !== null && event.date < today;
  const status = CHALLENGE_STATUS_META[row.productionStatus];
  return (
    <Link
      href={`/recursos/${row.id}`}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/resource-id", row.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      title={`${row.code} · ${row.title} · ${row.workflowName} · ${status.label}`}
      className={cn(
        "flex items-center gap-1.5 truncate rounded-md border bg-card px-1.5 py-1 text-[11px] shadow-xs transition-colors hover:border-foreground/20",
        overdue && "border-danger/30 bg-danger/5",
        closed && "opacity-60",
        draggable && "cursor-grab",
      )}
    >
      <StateIcon state={row.state} className="size-3" />
      <span className={cn("truncate font-medium", closed && "line-through")}>{row.title}</span>
      <span className={cn("ml-auto hidden shrink-0 rounded px-1 text-[10px] xl:inline", status.className)}>{status.label}</span>
      <VacationConflict conflicts={row.vacationConflicts} />
    </Link>
  );
}
