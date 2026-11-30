"use client";

import { useRef, useState, type PointerEvent } from "react";
import { cn } from "cn";
import { addDaysISO, formatDate } from "@/lib/domain/dates";
import { VACATION_STATUS_META } from "@/lib/domain/vacations";
import type { VacationEntry } from "@/server/queries/vacations";

type Period = { start: string; end: string };
type Gesture = {
  pointerId: number;
  mode: "move" | "start" | "end";
  origin: number;
  region: Element | null;
  initialScroll: number;
  moved: boolean;
};

function adjustPeriod(period: Period, mode: Gesture["mode"], days: number): Period {
  const start = mode === "end" ? period.start : addDaysISO(period.start, days);
  const end = mode === "start" ? period.end : addDaysISO(period.end, days);
  if (mode === "start" && start > end) return { start: end, end };
  if (mode === "end" && end < start) return { start, end: start };
  return { start, end };
}

export function VacationBar({ entry, clamp, x, dayWidth, editable, pending, onOpen, onSave }: {
  entry: VacationEntry; clamp: (date: string) => number; x: (date: string) => number; dayWidth: number;
  editable: boolean; pending: boolean; onOpen: () => void; onSave: (period: Period) => void;
}) {
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [draft, setDraft] = useState<Period | null>(null);
  const period = draft ?? entry;
  const endExclusive = addDaysISO(period.end, 1);
  const status = VACATION_STATUS_META[entry.status];
  const conflicts = entry.conflicts.map(({ label }) => label);
  const dates = `${formatDate(period.start)} – ${formatDate(period.end)}`;
  const label = `${entry.name} · ${dates} · ${status.label}${conflicts.length ? ` · Conflicto: ${conflicts.join(", ")}` : ""}`;

  function distance(event: PointerEvent<HTMLButtonElement>, drag: Gesture) {
    return event.clientX - drag.origin + (drag.region?.scrollLeft ?? 0) - drag.initialScroll;
  }

  function clearGesture() {
    if (gesture.current?.moved) suppressClick.current = true;
    gesture.current = null;
    setDraft(null);
  }

  return <button
    type="button"
    className={cn("absolute top-0.5 h-4 truncate rounded border px-1 text-left text-[10px] leading-none",
      status.className, conflicts.length > 0 && "ring-1 ring-warning",
      editable && "touch-none select-none cursor-grab active:cursor-grabbing", draft && "z-[2] ring-2 ring-primary")}
    style={{ left: clamp(period.start), width: clamp(endExclusive) - clamp(period.start) }}
    title={label} aria-label={label}
    onDragStart={(event) => event.preventDefault()}
    onPointerDown={(event) => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick.current = false;
      if (!editable || pending) return;
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      const mode = (event.target as HTMLElement).dataset.resize;
      const region = event.currentTarget.closest('[role="region"]');
      gesture.current = {
        pointerId: event.pointerId, mode: mode === "start" || mode === "end" ? mode : "move",
        origin: event.clientX, region, initialScroll: region?.scrollLeft ?? 0, moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={(event) => {
      const drag = gesture.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const delta = distance(event, drag);
      if (!drag.moved && Math.abs(delta) < 5) return;
      drag.moved = true;
      setDraft(adjustPeriod(entry, drag.mode, Math.round(delta / dayWidth)));
    }}
    onPointerUp={(event) => {
      const drag = gesture.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const delta = distance(event, drag);
      if (Math.abs(delta) >= 5) drag.moved = true;
      const next = adjustPeriod(entry, drag.mode, Math.round(delta / dayWidth));
      clearGesture();
      if (next.start !== entry.start || next.end !== entry.end) onSave(next);
    }}
    onPointerCancel={clearGesture}
    onLostPointerCapture={clearGesture}
    onClick={(event) => {
      if (event.detail !== 0 && suppressClick.current) return;
      onOpen();
    }}
  >
    {draft ? dates : status.label}
    {editable && !pending && x(period.start) === clamp(period.start) &&
      <span aria-hidden data-resize="start" className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize border-r border-current/25" />}
    {editable && !pending && x(endExclusive) === clamp(endExclusive) &&
      <span aria-hidden data-resize="end" className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize border-l border-current/25" />}
  </button>;
}
