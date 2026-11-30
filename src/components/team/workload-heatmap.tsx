"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDate } from "@/lib/domain/dates";

interface Member {
  user: { id: string; name: string; color: string; capacityHours?: number };
  role?: string;
  weeks: { week: string; hours: number }[];
}

/** Escalón 1–6 de la rampa secuencial según la ocupación (horas / capacidad). */
function step(ratio: number) {
  if (ratio <= 0) return 0;
  if (ratio <= 0.2) return 1;
  if (ratio <= 0.4) return 2;
  if (ratio <= 0.6) return 3;
  if (ratio <= 0.8) return 4;
  if (ratio <= 1) return 5;
  return 6;
}

export function WorkloadHeatmap({
  members,
  collaborators,
  weeks,
}: {
  members: Member[];
  collaborators: Member[];
  weeks: string[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-[2px] text-xs">
        <thead>
          <tr>
            <th className="w-56 px-2 pb-1 text-left font-medium text-muted-foreground">Persona</th>
            {weeks.map((w, i) => (
              <th key={w} className="px-1 pb-1 text-center font-medium text-muted-foreground">
                {i === 0 ? "Esta semana" : formatDate(w, "d MMM")}
              </th>
            ))}
          </tr>
        </thead>
        {[{ label: "Usuarios de Netex", items: members }, { label: "Personas asignables", items: collaborators }].map(({ label, items }) => (
        <tbody key={label}>
          <tr><th scope="rowgroup" colSpan={weeks.length + 1} className="rounded bg-subtle px-2 py-1.5 text-left font-semibold">{label}</th></tr>
          {!items.length && <tr><td colSpan={weeks.length + 1} className="px-2 py-2 text-muted-foreground">Sin personas para este rol.</td></tr>}
          {items.map((m) => (
            <tr key={m.user.id}>
              <td className="px-2 py-1">
                <Link href={`/recursos?responsable=${m.user.id}&cerrados=ocultar`} className="flex items-center gap-2 hover:underline">
                  <UserAvatar user={m.user} size="sm" />
                  <span className="truncate text-[13px]">{m.user.name}</span>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    {m.role}
                  </span>
                </Link>
              </td>
              {m.weeks.map(({ week, hours }) => {
                const capacity = m.user.capacityHours;
                const ratio = capacity ? hours / capacity : 0;
                const s = step(ratio);
                return (
                  <td key={week} className="p-0">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div
                          tabIndex={0}
                          className={cn(
                            "flex h-9 items-center justify-center gap-1 rounded-[4px] font-medium tabular outline-none transition-[filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring",
                            s === 0 && "bg-muted/40 text-muted-foreground/60",
                          )}
                          style={
                            s > 0
                              ? {
                                  backgroundColor: `var(--heat-${s})`,
                                  color: s <= 3 ? "var(--heat-ink-light)" : "var(--heat-ink-dark)",
                                }
                              : undefined
                          }
                          aria-label={`${m.user.name}, semana del ${formatDate(week)}: ${hours} horas asignadas${capacity ? ` de ${capacity} horas` : ""}`}
                        >
                          {hours > 0 ? roundHours(hours) : "·"}
                          {ratio > 1 && <TriangleAlert className="size-3" aria-label="Sobrecarga" />}
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="font-medium">
                          <span className="tabular">{hours} h</span>{capacity ? ` de ${capacity} h (${Math.round(ratio * 100)}%)` : " asignadas"}
                        </p>
                        <p className="text-muted-foreground">
                          {m.user.name} · semana del {formatDate(week, "d 'de' MMMM")}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        ))}
      </table>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
        Ocupación:
        {["≤20%", "≤40%", "≤60%", "≤80%", "≤100%", ">100%"].map((label, i) => (
          <span key={label} className="flex items-center gap-1">
            <span className="h-3 w-5 rounded-[3px]" style={{ backgroundColor: `var(--heat-${i + 1})` }} />
            {label}
          </span>
        ))}
        <span className="ml-2 flex items-center gap-1">
          <TriangleAlert className="size-3 text-viz-critical" /> sobrecarga
        </span>
      </div>
    </div>
  );
}

function roundHours(hours: number) {
  return hours < 1 ? hours : Math.round(hours);
}
