"use client";

import { addDays, format } from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { addDaysISO, daysBetween, formatDate, fromISODate, toISODate } from "@/lib/domain/dates";

const DAY_WIDTH = 20;
const LABEL_WIDTH = 320;
export const GANTT_DAYS = 84;

export function GanttNavigation({ start, onPrevious, onToday, onNext, nextDisabled, children }: {
  start: string; onPrevious: () => void; onToday: () => void; onNext: () => void; nextDisabled?: boolean; children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2">
      <Button size="icon-sm" variant="outline" aria-label="Semanas anteriores" onClick={onPrevious}><ChevronLeft /></Button>
      <Button size="sm" variant="outline" onClick={onToday}>Hoy</Button>
      <Button size="icon-sm" variant="outline" aria-label="Semanas siguientes" disabled={nextDisabled} onClick={onNext}><ChevronRight /></Button>
      <span className="text-sm font-medium">{formatDate(start, "d MMM")} – {formatDate(addDaysISO(start, GANTT_DAYS - 1), "d MMM yyyy")}</span>
      {children}
    </div>
  );
}

type Geometry = { x: (date: string) => number; clamp: (date: string) => number; dayWidth: number; weekends: number[] };

export function GanttGrid({ start, today, label, children }: {
  start: string; today: string; label: string; children: (geometry: Geometry) => ReactNode;
}) {
  const { days, months, weekends } = useMemo(() => {
    const days = Array.from({ length: GANTT_DAYS }, (_, index) => addDays(fromISODate(start), index));
    const months: { label: string; span: number }[] = [];
    const weekends: number[] = [];
    for (const [index, day] of days.entries()) {
      const label = format(day, "MMMM yyyy", { locale: es });
      const last = months.at(-1);
      if (last?.label === label) last.span++;
      else months.push({ label, span: 1 });
      if (day.getDay() === 0 || day.getDay() === 6) weekends.push(index);
    }
    return { days, months, weekends };
  }, [start]);
  const x = (date: string) => daysBetween(start, date) * DAY_WIDTH;
  const clamp = (date: string) => Math.max(0, Math.min(GANTT_DAYS * DAY_WIDTH, x(date)));
  const todayX = x(today);
  return (
    <div role="region" aria-label={label} tabIndex={0} className="@container min-h-0 min-w-0 flex-1 overflow-auto overscroll-x-contain border-t scrollbar-thin">
      <div style={{ width: LABEL_WIDTH + GANTT_DAYS * DAY_WIDTH }} className="relative">
        <div className="sticky top-0 z-20 flex border-b bg-subtle">
          <div className="left-0 z-10 shrink-0 border-r bg-subtle @min-[32rem]:sticky" style={{ width: LABEL_WIDTH }} />
          <div>
            <div className="flex">
              {months.map((month) => <div key={month.label} style={{ width: month.span * DAY_WIDTH }}
                className="truncate border-r px-2 py-1 text-xs font-medium capitalize">{month.label}</div>)}
            </div>
            <div className="flex">
              {days.map((day, index) => {
                const iso = toISODate(day);
                return <div key={iso} style={{ width: DAY_WIDTH }} className={cn(
                  "border-r py-0.5 text-center text-[10px] tabular",
                  weekends.includes(index) ? "text-muted-foreground/50" : "text-muted-foreground",
                  iso === today && "bg-primary font-semibold text-primary-foreground",
                )}>{format(day, "d")}</div>;
              })}
            </div>
          </div>
        </div>
        {children({ x, clamp, dayWidth: DAY_WIDTH, weekends })}
        {todayX >= 0 && todayX < GANTT_DAYS * DAY_WIDTH && (
          <div className="pointer-events-none absolute inset-y-0 z-10 w-px bg-primary"
            style={{ left: LABEL_WIDTH + todayX + DAY_WIDTH / 2 }} />
        )}
      </div>
    </div>
  );
}

export function GanttRow({ label, weekends, children, className, labelClassName }: {
  label: ReactNode; weekends: number[]; children?: ReactNode; className?: string; labelClassName?: string;
}) {
  return (
    <div className={cn("group flex border-b hover:bg-subtle", className ?? "h-9")}>
      <div className={cn("left-0 z-10 flex shrink-0 items-center gap-2 border-r px-3 group-hover:bg-subtle @min-[32rem]:sticky", labelClassName ?? "bg-background")}
        style={{ width: LABEL_WIDTH }}>{label}</div>
      <div className="relative" style={{ width: GANTT_DAYS * DAY_WIDTH }}>
        {weekends.map((index) => <div key={index} className="absolute inset-y-0 bg-muted/40" style={{ left: index * DAY_WIDTH, width: DAY_WIDTH }} />)}
        {children}
      </div>
    </div>
  );
}
