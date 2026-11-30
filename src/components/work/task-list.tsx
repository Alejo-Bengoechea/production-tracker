import Link from "next/link";
import { cn } from "cn";
import { StateIcon } from "@/components/shared/icons";
import { ColorDot, DueDate } from "@/components/shared/misc";
import { formatDate } from "@/lib/domain/dates";
import type { ResourceRow } from "@/server/queries/resources";

export function TaskList({
  resources,
  today,
  programs,
  emptyText,
}: {
  resources: ResourceRow[];
  today: string;
  programs: { id: string; code: string; color: string }[];
  emptyText: string;
}) {
  if (!resources.length) return <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;

  return (
    <ul className="divide-y">
      {resources.map((r) => {
        const program = programs.find((p) => p.id === r.programId);
        const overdue = r.state !== "archived" && !!r.dueDate && r.dueDate < today;
        return (
          <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-subtle">
            <StateIcon state={r.state} />
            <div className="min-w-0 flex-1">
              <Link href={`/recursos/${r.id}`} className="block min-w-0 truncate text-[13px] hover:underline">
                {r.title}
              </Link>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                {program && (
                  <span className="inline-flex items-center gap-1">
                    <ColorDot color={program.color} className="size-1.5" />
                    <span className="font-mono">{r.code}</span>
                  </span>
                )}
                <span>· {r.estimatedHours} h</span>
                {r.deliveredAt && <span>· Entregado {formatDate(r.deliveredAt)}</span>}
              </div>
            </div>
            {r.state !== "archived" && (
              <DueDate date={r.dueDate} today={today} className={cn("text-xs", overdue && "font-medium")} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
