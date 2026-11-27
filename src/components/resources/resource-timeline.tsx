"use client";

import { addDays, format } from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight, GanttChart } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { cn } from "cn";
import { StatusIcon } from "@/components/shared/icons";
import { EmptyState } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { STAGE_STATE_META } from "@/lib/constants";
import { addDaysISO, daysBetween, formatDate, fromISODate, toISODate } from "@/lib/domain/dates";
import { defaultTimelineStart } from "@/lib/domain/workload";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow, StageSegment } from "@/server/queries/resources";

const DAY_W = 20;
const DAYS = 84;
const LEFT_W = 320;

export function ResourceTimeline({
  rows,
  stages,
  lookups,
  today,
  start,
  onStartChange,
}: {
  rows: ResourceRow[];
  stages: StageSegment[];
  lookups: Lookups;
  today: string;
  start: string;
  onStartChange: (start: string) => void;
}) {
  const end = addDaysISO(start, DAYS - 1);
  const days = useMemo(
    () => Array.from({ length: DAYS }, (_, i) => addDays(fromISODate(start), i)),
    [start],
  );
  const months = useMemo(() => {
    const out: { label: string; span: number }[] = [];
    for (const d of days) {
      const label = format(d, "MMMM yyyy", { locale: es });
      if (out.length && out[out.length - 1].label === label) out[out.length - 1].span++;
      else out.push({ label, span: 1 });
    }
    return out;
  }, [days]);

  const stagesByResource = useMemo(() => {
    const map = new Map<string, StageSegment[]>();
    for (const s of stages) map.set(s.resourceId, [...(map.get(s.resourceId) ?? []), s]);
    return map;
  }, [stages]);

  const visible = useMemo(
    () =>
      rows
        .map((r) => {
          const segs = (stagesByResource.get(r.id) ?? []).filter((s) => s.plannedStart && s.plannedEnd && s.state !== "skipped");
          const first = segs[0]?.plannedStart ?? r.startDate;
          const last = segs[segs.length - 1]?.plannedEnd ?? r.dueDate;
          return { r, segs, first, last };
        })
        .filter(({ first, last, r }) => {
          const a = first ?? r.dueDate;
          const b = last ?? r.dueDate;
          return a && b && b >= start && a <= end;
        })
        .sort((a, b) => (a.first ?? "").localeCompare(b.first ?? "")),
    [rows, stagesByResource, start, end],
  );

  const statusById = new Map(lookups.statuses.map((s) => [s.id, s]));
  const userById = new Map(lookups.users.map((u) => [u.id, u]));
  const todayX = daysBetween(start, today) * DAY_W;
  const clampX = (iso: string) => Math.max(0, Math.min(DAYS, daysBetween(start, iso))) * DAY_W;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-2">
        <Button size="icon-sm" variant="outline" aria-label="Semanas anteriores" onClick={() => onStartChange(addDaysISO(start, -28))}>
          <ChevronLeft />
        </Button>
        <Button size="sm" variant="outline" onClick={() => onStartChange(defaultTimelineStart(today))}>
          Hoy
        </Button>
        <Button size="icon-sm" variant="outline" aria-label="Semanas siguientes" onClick={() => onStartChange(addDaysISO(start, 28))}>
          <ChevronRight />
        </Button>
        <span className="text-sm font-medium">
          {formatDate(start, "d MMM")} – {formatDate(end, "d MMM yyyy")}
        </span>
        <div className="ml-auto flex items-center gap-3 text-[11px] text-muted-foreground">
          {(["done", "in_progress", "pending"] as const).map((s) => (
            <span key={s} className="flex items-center gap-1">
              <span className={cn("h-2 w-4 rounded-sm bg-primary", s === "pending" && "opacity-30", s === "in_progress" && "ring-2 ring-primary/30")} />
              {STAGE_STATE_META[s].label}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <span className="size-2 rotate-45 bg-foreground" /> Deadline
          </span>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={GanttChart} title="Nada planificado en este periodo" description="Cambia de periodo o ajusta los filtros." />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto border-t scrollbar-thin">
          <div style={{ width: LEFT_W + DAYS * DAY_W }} className="relative">
            {/* Cabecera */}
            <div className="sticky top-0 z-20 flex border-b bg-subtle">
              <div className="sticky left-0 z-10 shrink-0 border-r bg-subtle" style={{ width: LEFT_W }} />
              <div>
                <div className="flex">
                  {months.map((m) => (
                    <div key={m.label} style={{ width: m.span * DAY_W }} className="truncate border-r px-2 py-1 text-xs font-medium capitalize">
                      {m.label}
                    </div>
                  ))}
                </div>
                <div className="flex">
                  {days.map((d) => {
                    const iso = toISODate(d);
                    const weekend = d.getDay() === 0 || d.getDay() === 6;
                    return (
                      <div
                        key={iso}
                        style={{ width: DAY_W }}
                        className={cn(
                          "border-r py-0.5 text-center text-[10px] tabular",
                          weekend ? "text-muted-foreground/50" : "text-muted-foreground",
                          iso === today && "bg-primary font-semibold text-primary-foreground",
                        )}
                      >
                        {format(d, "d")}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Filas */}
            {visible.map(({ r, segs }) => {
              const status = statusById.get(r.statusId);
              const lastEnd = segs[segs.length - 1]?.plannedEnd;
              const late = r.dueDate && lastEnd && lastEnd > r.dueDate;
              return (
                <div key={r.id} className="group flex h-9 border-b hover:bg-subtle">
                  <div className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r bg-background px-3 group-hover:bg-subtle" style={{ width: LEFT_W }}>
                    {status && <StatusIcon category={status.category} color={status.color} />}
                    <span className="w-[86px] shrink-0 truncate font-mono text-[11px] text-muted-foreground">{r.code}</span>
                    <Link href={`/recursos/${r.id}`} className="truncate text-[13px] hover:underline" title={r.title}>
                      {r.title}
                    </Link>
                  </div>
                  <div className="relative" style={{ width: DAYS * DAY_W }}>
                    {days.map((d, i) =>
                      d.getDay() === 0 || d.getDay() === 6 ? (
                        <div key={i} className="absolute inset-y-0 bg-muted/40" style={{ left: i * DAY_W, width: DAY_W }} />
                      ) : null,
                    )}
                    {segs.map((s) => {
                      if (s.plannedEnd! < start || s.plannedStart! > end) return null;
                      const left = clampX(s.plannedStart!);
                      const right = clampX(addDaysISO(s.plannedEnd!, 1));
                      const assignee = s.assigneeId ? userById.get(s.assigneeId)?.name : "Sin asignar";
                      return (
                        <div
                          key={s.id}
                          title={`${s.name} · ${formatDate(s.plannedStart)} → ${formatDate(s.plannedEnd)} · ${assignee} · ${STAGE_STATE_META[s.state].label}`}
                          className={cn(
                            "absolute top-2 h-5 rounded-sm border border-background",
                            s.state === "pending" && "opacity-35",
                            s.state === "in_progress" && "ring-2 ring-offset-0",
                          )}
                          style={{
                            left,
                            width: Math.max(4, right - left),
                            backgroundColor: s.color,
                            ...(s.state === "in_progress" ? { ["--tw-ring-color" as string]: `${s.color}55` } : {}),
                          }}
                        />
                      );
                    })}
                    {r.dueDate && r.dueDate >= start && r.dueDate <= end && (
                      <div
                        title={`Deadline ${formatDate(r.dueDate, "d MMM yyyy")}`}
                        className={cn("absolute top-3 size-2.5 rotate-45", late ? "bg-danger" : "bg-foreground")}
                        style={{ left: daysBetween(start, r.dueDate) * DAY_W + DAY_W / 2 - 5 }}
                      />
                    )}
                  </div>
                </div>
              );
            })}

            {todayX >= 0 && todayX <= DAYS * DAY_W && (
              <div
                className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-primary"
                style={{ left: LEFT_W + todayX + DAY_W / 2 }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
