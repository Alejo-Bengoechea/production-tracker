"use client";

import { Check, CircleDashed, Loader, RotateCcw, SkipForward, Play, CalendarClock } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ColorDot } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { STAGE_STATE_META } from "@/lib/constants";
import { daysBetween, formatDate, formatTimestamp, workingDaysBetween } from "@/lib/domain/dates";
import { replanAction, transitionStageAction, updateStageAction } from "@/server/actions/resources";
import type { ActionResult } from "@/server/actions/run";
import type { Lookups } from "@/server/queries/lookups";
import type { StageSegment } from "@/server/queries/resources";
import { UserPicker } from "../pickers";

export function StagePipeline({
  resourceId,
  stages,
  lookups,
  today,
  dueDate,
  canEdit,
}: {
  resourceId: string;
  stages: StageSegment[];
  lookups: Lookups;
  today: string;
  dueDate: string | null;
  canEdit: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult<unknown>>, ok?: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else if (ok) toast.success(ok);
    });

  const lastEnd = stages.filter((s) => s.state !== "skipped").at(-1)?.plannedEnd ?? null;
  const late = dueDate && lastEnd && lastEnd > dueDate;
  const done = stages.filter((s) => s.state === "done").length;
  const total = stages.filter((s) => s.state !== "skipped").length;

  if (!stages.length) {
    return <p className="text-sm text-muted-foreground">El flujo asignado no tiene etapas.</p>;
  }

  return (
    <div className={cn("transition-opacity", pending && "pointer-events-none opacity-60")}>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="tabular">
          {done}/{total} etapas completadas
        </span>
        {lastEnd && (
          <span className={cn("flex items-center gap-1", late && "font-medium text-warning")}>
            <CalendarClock className="size-3.5" />
            Fin planificado {formatDate(lastEnd, "d MMM")}
            {late && ` · ${daysBetween(dueDate!, lastEnd)} días después del deadline`}
          </span>
        )}
        {canEdit && (
          <Button
            size="xs"
            variant="ghost"
            className="ml-auto"
            onClick={() => run(() => replanAction(resourceId, today), "Etapas pendientes replanificadas desde hoy")}
          >
            <RotateCcw /> Replanificar desde hoy
          </Button>
        )}
      </div>

      <ol className="relative">
        {stages.map((s, i) => {
          const role = lookups.roles.find((r) => r.id === s.roleId);
          const overdue = (s.state === "in_progress" || s.state === "pending") && s.plannedEnd && s.plannedEnd < today;
          const isLast = i === stages.length - 1;
          return (
            <li key={s.id} className="relative flex gap-3 pb-1">
              {!isLast && (
                <span
                  className={cn("absolute left-[13px] top-8 bottom-0 w-0.5", s.state === "done" ? "bg-success/60" : "bg-border")}
                  aria-hidden
                />
              )}
              <StageDot state={s.state} index={i} color={s.color} />
              <div
                className={cn(
                  "mb-2 flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2",
                  s.state === "in_progress" ? "border-primary/30 bg-primary/[0.03]" : "bg-card",
                  s.state === "skipped" && "opacity-60",
                )}
              >
                <div className="min-w-0 flex-1 basis-48">
                  <div className="flex items-center gap-2">
                    <span className={cn("text-[13px] font-medium", s.state === "skipped" && "line-through")}>{s.name}</span>
                    {role && (
                      <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground">
                        <ColorDot color={role.color} className="size-1.5" />
                        {role.key}
                      </span>
                    )}
                    {overdue && <span className="text-[11px] font-medium text-danger">Retrasada {daysBetween(s.plannedEnd!, today)} d</span>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                    <PlannedDates stage={s} canEdit={canEdit} onSave={(patch) => run(() => updateStageAction(s.id, patch))} />
                    <span>· {s.estimatedHours} h</span>
                    {s.completedAt && <span title={formatTimestamp(s.completedAt)}>· Completada {formatTimestamp(s.completedAt, "d MMM")}</span>}
                    {s.state === "in_progress" && s.startedAt && (
                      <span title={formatTimestamp(s.startedAt)}>· Iniciada {formatTimestamp(s.startedAt, "d MMM")}</span>
                    )}
                  </div>
                </div>
                <UserPicker
                  value={s.assigneeId}
                  users={lookups.users}
                  role={role}
                  disabled={!canEdit || s.state === "done"}
                  onChange={(u) => run(() => updateStageAction(s.id, { assigneeId: u }))}
                  className="w-40"
                />
                {canEdit && (
                  <div className="flex items-center gap-1">
                    {s.state === "pending" && (
                      <Button size="xs" variant="outline" onClick={() => run(() => transitionStageAction(s.id, "start"))}>
                        <Play /> Iniciar
                      </Button>
                    )}
                    {s.state === "in_progress" && (
                      <Button size="xs" onClick={() => run(() => transitionStageAction(s.id, "complete"), `«${s.name}» completada`)}>
                        <Check /> Completar
                      </Button>
                    )}
                    {(s.state === "pending" || s.state === "in_progress") && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button size="icon-xs" variant="ghost" aria-label="Omitir etapa" onClick={() => run(() => transitionStageAction(s.id, "skip"))}>
                            <SkipForward />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Omitir etapa</TooltipContent>
                      </Tooltip>
                    )}
                    {(s.state === "done" || s.state === "skipped") && (
                      <Button size="xs" variant="ghost" onClick={() => run(() => transitionStageAction(s.id, "reopen"))}>
                        <RotateCcw /> Reabrir
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function StageDot({ state, index, color }: { state: StageSegment["state"]; index: number; color: string }) {
  const base = "relative z-[1] mt-1.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold";
  if (state === "done") {
    return (
      <span className={cn(base, "border-success bg-success text-white")} title={STAGE_STATE_META.done.label}>
        <Check className="size-3.5" />
      </span>
    );
  }
  if (state === "in_progress") {
    return (
      <span className={cn(base, "bg-background")} style={{ borderColor: color, color }} title={STAGE_STATE_META.in_progress.label}>
        <Loader className="size-3.5 animate-[spin_3s_linear_infinite]" />
      </span>
    );
  }
  if (state === "skipped") {
    return (
      <span className={cn(base, "border-dashed border-muted-foreground/40 bg-background text-muted-foreground")} title={STAGE_STATE_META.skipped.label}>
        <CircleDashed className="size-3.5" />
      </span>
    );
  }
  return (
    <span className={cn(base, "border-border bg-background text-muted-foreground")} title={STAGE_STATE_META.pending.label}>
      {index + 1}
    </span>
  );
}

function PlannedDates({
  stage,
  canEdit,
  onSave,
}: {
  stage: StageSegment;
  canEdit: boolean;
  onSave: (patch: { plannedStart: string | null; plannedEnd: string | null }) => void;
}) {
  const label =
    stage.plannedStart && stage.plannedEnd
      ? `${formatDate(stage.plannedStart)} → ${formatDate(stage.plannedEnd)} · ${workingDaysBetween(stage.plannedStart, stage.plannedEnd)} d lab.`
      : "Sin planificar";
  if (!canEdit) return <span>{label}</span>;
  return (
    <Popover>
      <PopoverTrigger className="rounded px-0.5 hover:bg-accent hover:text-foreground">{label}</PopoverTrigger>
      <PopoverContent className="w-64" align="start">
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            onSave({
              plannedStart: (data.get("start") as string) || null,
              plannedEnd: (data.get("end") as string) || null,
            });
          }}
        >
          <p className="text-xs font-medium">Planificación de «{stage.name}»</p>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Inicio
            <Input type="date" name="start" defaultValue={stage.plannedStart ?? ""} />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Fin
            <Input type="date" name="end" defaultValue={stage.plannedEnd ?? ""} />
          </label>
          <Button size="sm" type="submit">
            Guardar fechas
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
