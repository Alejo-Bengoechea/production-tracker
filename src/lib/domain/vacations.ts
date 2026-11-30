import type { VacationStatus } from "@/db/schema";

export const VACATION_STATUS_META = {
  pending: { label: "Pendiente", className: "border-warning/60 bg-warning/20 text-foreground" },
  approved: { label: "Aprobada", className: "border-success/60 bg-success/20 text-foreground" },
  rejected: { label: "Rechazada", className: "border-danger/50 bg-danger/10 text-foreground" },
} satisfies Record<VacationStatus, { label: string; className: string }>;

export function vacationOverlap(start: string, end: string, otherStart: string, otherEnd: string) {
  if (start > end || otherStart > otherEnd || start > otherEnd || otherStart > end) return null;
  return { start: start > otherStart ? start : otherStart, end: end < otherEnd ? end : otherEnd };
}
