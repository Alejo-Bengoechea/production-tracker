import type { EntityState } from "@/db/schema";
import { addDaysISO, daysBetween, type ISODate } from "./dates";

export type AlertKind = "overdue" | "due_soon" | "dependency" | "unassigned" | "overload";

export type AlertSeverity = "high" | "medium" | "low";

export interface Alert {
  id: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  detail: string;
  resourceId?: string;
  userId?: string;
  date?: ISODate | null;
}

export const ALERT_META: Record<AlertKind, { label: string; severity: AlertSeverity }> = {
  overdue: { label: "Deadline vencido", severity: "high" },
  due_soon: { label: "Vence pronto", severity: "medium" },
  dependency: { label: "Dependencia pendiente", severity: "medium" },
  overload: { label: "Sobrecarga", severity: "medium" },
  unassigned: { label: "Sin responsable", severity: "low" },
};

export interface AlertResourceInput {
  id: string;
  code: string;
  title: string;
  state: EntityState;
  dueDate: ISODate | null;
  blockedBy: number;
  assignments: Record<string, string>;
}

export interface AlertUserInput {
  id: string;
  name: string;
  capacityHours: number;
  currentWeekHours: number;
}

export function computeAlerts(input: {
  today: ISODate;
  alertDays: number;
  resources: AlertResourceInput[];
  users: AlertUserInput[];
}): Alert[] {
  const { today, alertDays } = input;
  const alerts: Alert[] = [];
  const soonLimit = addDaysISO(today, alertDays);

  for (const r of input.resources) {
    if (r.state === "archived") continue;
    const label = `${r.code} · ${r.title}`;

    if (r.dueDate && r.dueDate < today) {
      const late = daysBetween(r.dueDate, today);
      alerts.push({
        id: `overdue:${r.id}`,
        kind: "overdue",
        severity: "high",
        title: label,
        detail: `Deadline vencido hace ${late} ${late === 1 ? "día" : "días"}`,
        resourceId: r.id,
        date: r.dueDate,
      });
    } else if (r.dueDate && r.dueDate <= soonLimit) {
      const left = daysBetween(today, r.dueDate);
      alerts.push({
        id: `due:${r.id}`,
        kind: "due_soon",
        severity: "medium",
        title: label,
        detail: left === 0 ? "Vence hoy" : `Vence en ${left} ${left === 1 ? "día" : "días"}`,
        resourceId: r.id,
        date: r.dueDate,
      });
    }

    if (r.blockedBy > 0) {
      alerts.push({
        id: `dep:${r.id}`,
        kind: "dependency",
        severity: "medium",
        title: label,
        detail: `Depende de ${r.blockedBy} ${r.blockedBy === 1 ? "challenge no entregado" : "challenges no entregados"}`,
        resourceId: r.id,
        date: r.dueDate,
      });
    }

    if (r.state === "active" && Object.keys(r.assignments).length === 0) {
      alerts.push({
        id: `unassigned:${r.id}`,
        kind: "unassigned",
        severity: "low",
        title: label,
        detail: "No tiene responsables asignados",
        resourceId: r.id,
        date: r.dueDate,
      });
    }
  }

  for (const u of input.users) {
    if (u.capacityHours > 0 && u.currentWeekHours > u.capacityHours) {
      alerts.push({
        id: `overload:${u.id}`,
        kind: "overload",
        severity: "medium",
        title: u.name,
        detail: `${Math.round(u.currentWeekHours)} h asignadas esta semana para ${u.capacityHours} h de capacidad`,
        userId: u.id,
      });
    }
  }

  const rank: Record<AlertSeverity, number> = { high: 0, medium: 1, low: 2 };
  return alerts.sort(
    (a, b) => rank[a.severity] - rank[b.severity] || (a.date ?? "9999").localeCompare(b.date ?? "9999"),
  );
}
