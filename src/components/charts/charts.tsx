"use client";

import { AlertTriangle, CircleCheck, Table2, BarChart3 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Gráficos ligeros en HTML/CSS (sin dependencias) siguiendo las especificaciones de marca:
 * barras ≤ 24px con extremo redondeado de 4px y base recta, una sola serie en el acento,
 * valor en la punta, rejilla de 1px recesiva y tooltip en hover y foco de teclado.
 */

export interface BarItem {
  key: string;
  label: React.ReactNode;
  value: number;
  href?: string;
  tooltip?: React.ReactNode;
  meta?: React.ReactNode;
}

export function BarList({
  items,
  valueLabel = (v: number) => String(v),
  emptyText = "Sin datos",
}: {
  items: BarItem[];
  valueLabel?: (v: number) => string;
  emptyText?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="grid gap-1.5">
      {items.map((item) => {
        const pct = (item.value / max) * 100;
        const row = (
          <div className="grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-3 rounded-md px-1 py-0.5 outline-none transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-ring/50">
            <span className="flex min-w-0 items-center gap-1.5 truncate text-[13px]">{item.label}</span>
            <span className="flex h-5 items-center">
              {item.value > 0 && (
                <span className="h-4 rounded-r-[4px] bg-viz-1 transition-[width]" style={{ width: `max(${pct}%, 3px)` }} />
              )}
              <span className="ml-1.5 text-xs font-medium tabular">{valueLabel(item.value)}</span>
            </span>
            <span className="text-right text-[11px] text-muted-foreground">{item.meta}</span>
          </div>
        );
        const content = item.href ? (
          <Link href={item.href} className="block outline-none">
            {row}
          </Link>
        ) : (
          <div tabIndex={0} className="outline-none">
            {row}
          </div>
        );
        return (
          <li key={item.key}>
            {item.tooltip ? (
              <Tooltip>
                <TooltipTrigger asChild>{content}</TooltipTrigger>
                <TooltipContent side="right">{item.tooltip}</TooltipContent>
              </Tooltip>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Medidor de carga: el relleno comunica la severidad; nunca solo con color (icono + texto). */
export function LoadMeter({ value, capacity }: { value: number; capacity: number }) {
  const ratio = capacity > 0 ? value / capacity : value > 0 ? 2 : 0;
  const level = ratio > 1 ? "over" : ratio > 0.8 ? "high" : "ok";
  const fill = level === "over" ? "bg-viz-critical" : level === "high" ? "bg-viz-warning" : "bg-viz-1";
  const track = level === "over" ? "bg-viz-critical/15" : level === "high" ? "bg-viz-warning/20" : "bg-viz-1-track";
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full", track)} role="meter" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full", fill)} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  );
}

export function LoadLabel({ value, capacity }: { value: number; capacity: number }) {
  const ratio = capacity > 0 ? value / capacity : 0;
  if (ratio > 1) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground">
        <AlertTriangle className="size-3 text-viz-critical" /> Sobrecarga
      </span>
    );
  }
  if (ratio > 0.8) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground/80">
        <AlertTriangle className="size-3 text-viz-warning" /> Al límite
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
      <CircleCheck className="size-3 text-viz-good" /> Disponible
    </span>
  );
}

export interface WeekPoint {
  week: string;
  label: string;
  isoWeek: number;
  isCurrent: boolean;
  isFuture: boolean;
  delivered: number;
  planned: number;
}

/** Máximo "redondo" del eje: par y múltiplo de una unidad limpia para que el tick medio sea entero. */
function niceMax(value: number) {
  if (value <= 4) return 4;
  const unit = value <= 10 ? 1 : value <= 20 ? 2 : value <= 50 ? 5 : 10;
  return Math.ceil(value / (2 * unit)) * 2 * unit;
}

/** Columnas por semana: entregados (reales) frente a deadlines planificados, con vista de tabla. */
export function ThroughputChart({ data }: { data: WeekPoint[] }) {
  const [asTable, setAsTable] = useState(false);
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.delivered, d.planned))));
  const ticks = [max, max / 2, 0];
  const H = 160;

  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-viz-1" /> Entregados
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-viz-1-soft" /> Deadlines planificados
        </span>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-accent hover:text-foreground"
        >
          {asTable ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
          {asTable ? "Ver gráfico" : "Ver tabla"}
        </button>
      </div>

      {asTable ? (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1 font-medium">Semana</th>
              <th className="py-1 text-right font-medium">Entregados</th>
              <th className="py-1 text-right font-medium">Deadlines</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.week} className={cn("border-t", d.isCurrent && "font-medium")}>
                <td className="py-1">{d.label} · Semana {d.isoWeek}{d.isCurrent && " (actual)"}</td>
                <td className="py-1 text-right tabular">{d.isFuture ? "—" : d.delivered}</td>
                <td className="py-1 text-right tabular">{d.planned}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="flex overflow-x-auto scrollbar-thin">
          <div className="relative mr-2 flex w-6 flex-col justify-between text-right text-[10px] text-muted-foreground tabular" style={{ height: H }}>
            {ticks.map((t) => (
              <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">
                {t}
              </span>
            ))}
          </div>
          <div className="relative min-w-[32rem] flex-1">
            <div className="absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: H }} aria-hidden>
              {ticks.map((t) => (
                <div key={t} className={cn("h-px", t === 0 ? "bg-border" : "bg-viz-grid")} />
              ))}
            </div>
            <div className="relative flex items-end justify-between gap-1" style={{ height: H }}>
              {data.map((d) => (
                <Tooltip key={d.week}>
                  <TooltipTrigger asChild>
                    <div
                      tabIndex={0}
                      className="group flex h-full flex-1 items-end justify-center gap-0.5 rounded-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50"
                      aria-label={`Semana ${d.isoWeek} del ${d.label}: ${d.delivered} entregados, ${d.planned} deadlines`}
                    >
                      {!d.isFuture && (
                        <span
                          className="w-full max-w-3 rounded-t-[4px] bg-viz-1"
                          style={{ height: d.delivered ? `${(d.delivered / max) * 100}%` : 0 }}
                        />
                      )}
                      {(d.isFuture || d.isCurrent) && (
                        <span
                          className="w-full max-w-3 rounded-t-[4px] bg-viz-1-soft"
                          style={{ height: d.planned ? `${(d.planned / max) * 100}%` : 0 }}
                        />
                      )}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="mb-1 font-medium">Semana {d.isoWeek} del {d.label}{d.isCurrent ? " (actual)" : ""}</p>
                    {!d.isFuture && (
                      <p className="flex items-center gap-1.5">
                        <span className="h-0.5 w-3 bg-viz-1" />
                        <strong className="tabular">{d.delivered}</strong> entregados
                      </p>
                    )}
                    <p className="flex items-center gap-1.5">
                      <span className="h-0.5 w-3 bg-viz-1-soft" />
                      <strong className="tabular">{d.planned}</strong> deadlines
                    </p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between gap-1 text-[10px] text-muted-foreground">
              {data.map((d) => (
                <span key={d.week} className={cn("flex-1 text-center", d.isCurrent && "font-semibold text-foreground")}>
                  <span className="block whitespace-nowrap">{d.label}</span>
                  <span className="block">S{d.isoWeek}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function StatTile({
  label,
  value,
  hint,
  icon,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  href?: string;
}) {
  const body = (
    <div className="flex h-full flex-col rounded-xl border bg-card px-4 py-3 transition-colors hover:border-foreground/15">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </span>
      <span className="mt-1 text-[28px] font-semibold leading-tight tracking-tight">
        {value}
      </span>
      {hint && <span className="mt-auto pt-1 text-[11px] text-muted-foreground">{hint}</span>}
    </div>
  );
  return href ? (
    <Link href={href} className="block outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}
