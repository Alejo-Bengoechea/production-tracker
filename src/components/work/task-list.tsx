"use client";

import { Check, Play } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ColorDot, DueDate } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { formatDate, formatTimestamp } from "@/lib/domain/dates";
import { transitionStageAction } from "@/server/actions/resources";
import type { ResourceRow, StageSegment } from "@/server/queries/resources";

export type Task = StageSegment & { resource: ResourceRow };

export function TaskList({
  tasks,
  today,
  programs,
  canEdit,
  emptyText,
  showOwner,
  users,
}: {
  tasks: Task[];
  today: string;
  programs: { id: string; code: string; color: string }[];
  canEdit: boolean;
  emptyText: string;
  showOwner?: boolean;
  users?: { id: string; name: string }[];
}) {
  const [pending, startTransition] = useTransition();
  if (!tasks.length) return <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;

  return (
    <ul className={cn("divide-y", pending && "opacity-60")}>
      {tasks.map((t) => {
        const program = programs.find((p) => p.id === t.resource.programId);
        const overdue = t.state !== "done" && t.plannedEnd && t.plannedEnd < today;
        return (
          <li key={t.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-subtle">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: t.color }} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[13px]">
                <span className="font-medium">{t.name}</span>
                <span className="text-muted-foreground">·</span>
                <Link href={`/recursos/${t.resource.id}`} className="min-w-0 truncate hover:underline">
                  {t.resource.title}
                </Link>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                {program && (
                  <span className="inline-flex items-center gap-1">
                    <ColorDot color={program.color} className="size-1.5" />
                    <span className="font-mono">{t.resource.code}</span>
                  </span>
                )}
                {t.plannedStart && t.plannedEnd && (
                  <span>
                    · {formatDate(t.plannedStart)} → {formatDate(t.plannedEnd)}
                  </span>
                )}
                <span>· {t.estimatedHours} h</span>
                {t.completedAt && <span>· Completada {formatTimestamp(t.completedAt, "d MMM HH:mm")}</span>}
                {showOwner && users && (
                  <span>· {users.find((u) => u.id === t.assigneeId)?.name ?? "Sin asignar"}</span>
                )}
              </div>
            </div>
            {t.state !== "done" && (
              <div className="text-right text-xs">
                <DueDate date={t.plannedEnd} today={today} className={cn(overdue && "font-medium")} />
                <p className="text-[10px] text-muted-foreground">fin de etapa</p>
              </div>
            )}
            {canEdit && t.state === "in_progress" && (
              <Button
                size="xs"
                onClick={() =>
                  startTransition(async () => {
                    const res = await transitionStageAction(t.id, "complete");
                    if (!res.ok) toast.error(res.error);
                    else toast.success(`«${t.name}» completada`);
                  })
                }
              >
                <Check /> Completar
              </Button>
            )}
            {canEdit && t.state === "pending" && (
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  startTransition(async () => {
                    const res = await transitionStageAction(t.id, "start");
                    if (!res.ok) toast.error(res.error);
                  })
                }
              >
                <Play /> Iniciar
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
