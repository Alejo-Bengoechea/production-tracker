"use client";

import { addMonths } from "date-fns";
import { GanttChart } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { StateIcon } from "@/components/shared/icons";
import { GANTT_DAYS, GanttGrid, GanttNavigation, GanttRow } from "@/components/shared/gantt";
import { EmptyState } from "@/components/shared/misc";
import { VacationConflict } from "@/components/shared/vacation-conflict";
import { CHALLENGE_STATE_META } from "@/lib/constants";
import { CHALLENGE_DISPLAY_STATES } from "@/lib/domain/challenge-state";
import { CHALLENGE_STATUS_META } from "@/lib/domain/challenge-pipeline";
import { addDaysISO, formatDate, fromISODate, isISODate, toISODate } from "@/lib/domain/dates";
import { defaultTimelineStart } from "@/lib/domain/workload";
import type { ResourceRow } from "@/server/queries/resources";

export function ResourceTimeline({ rows, today, start: requestedStart, onStartChange }: {
  rows: ResourceRow[]; today: string; start: string; onStartChange: (start: string) => void;
}) {
  const lastTaskEnd = rows.reduce((latest, row) => row.dueDate && row.dueDate > latest ? row.dueDate : latest, "");
  const maxEnd = toISODate(addMonths(fromISODate(lastTaskEnd || today), 6));
  const maxStart = addDaysISO(maxEnd, 1 - GANTT_DAYS);
  const boundStart = (date: string) => date > maxStart ? maxStart : date;
  const start = boundStart(isISODate(requestedStart) ? requestedStart : defaultTimelineStart(today));
  const end = addDaysISO(start, GANTT_DAYS - 1);
  const visible = rows.map((row) => ({
    row, first: row.startDate ?? row.dueDate, last: row.dueDate ?? row.startDate,
  })).filter(({ first, last }) => !first || !last || (first <= end && last >= start))
    .sort((a, b) => (a.first ?? "").localeCompare(b.first ?? ""));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <GanttNavigation start={start} onPrevious={() => onStartChange(addDaysISO(start, -28))}
        onToday={() => onStartChange(boundStart(defaultTimelineStart(today)))}
        onNext={() => onStartChange(boundStart(addDaysISO(start, 28)))} nextDisabled={start === maxStart}>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          {CHALLENGE_DISPLAY_STATES.map((state) => <span key={state} className="flex items-center gap-1"><StateIcon state={state} />{CHALLENGE_STATE_META[state].label}</span>)}
          <span className="flex items-center gap-1"><span className="size-2 rotate-45 bg-foreground" /> Deadline</span>
        </div>
      </GanttNavigation>
      {!visible.length && <EmptyState icon={GanttChart} title="Nada planificado en este periodo" description="Cambia de periodo o ajusta los filtros." />}
      <GanttGrid start={start} today={today} label="Cronograma Gantt">
        {({ clamp, x, dayWidth, weekends }) => visible.map(({ row, first, last }) => (
          <GanttRow key={row.id} weekends={weekends} label={
            <>
              <StateIcon state={row.state} />
              <span className="w-[86px] shrink-0 truncate font-mono text-[11px] text-muted-foreground">{row.code}</span>
              <Link href={`/recursos/${row.id}`} className="min-w-0 flex-1 truncate text-[13px] hover:underline"
                title={`${row.title} · ${row.workflowName} · ${CHALLENGE_STATUS_META[row.productionStatus].label}`}>{row.title}</Link>
              <span className={cn("shrink-0 rounded px-1 text-[10px]", CHALLENGE_STATUS_META[row.productionStatus].className)}>
                {CHALLENGE_STATUS_META[row.productionStatus].label}
              </span>
              <VacationConflict conflicts={row.vacationConflicts} />
            </>
          }>
            {first && last && first <= last && (
              <div
                title={`${formatDate(first)} → ${formatDate(last)} · ${CHALLENGE_STATE_META[row.state].label}`}
                className={cn("absolute top-2 h-5 rounded-sm border border-background", row.state === "archived" && "opacity-50",
                  row.vacationConflicts?.length && "ring-2 ring-warning")}
                style={{
                  left: clamp(first),
                  width: Math.max(4, clamp(addDaysISO(last, 1)) - clamp(first)),
                  backgroundColor: CHALLENGE_STATE_META[row.state].color,
                }}
              />
            )}
            {!row.startDate && !row.dueDate && <span className="absolute left-2 top-2 text-xs text-muted-foreground">Sin fechas</span>}
            {row.dueDate && row.dueDate >= start && row.dueDate <= end && (
              <div title={`Deadline ${formatDate(row.dueDate, "d MMM yyyy")}`}
                className="absolute top-3 size-2.5 rotate-45 bg-foreground"
                style={{ left: x(row.dueDate) + dayWidth / 2 - 5 }} />
            )}
          </GanttRow>
        ))}
      </GanttGrid>
    </div>
  );
}
