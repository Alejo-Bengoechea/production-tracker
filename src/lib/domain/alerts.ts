import type { StatusCategory } from "@/db/schema";
import { CLOSED_CATEGORIES } from "../constants";
import { addDaysISO, daysBetween, type ISODate } from "./dates";

export type AlertKind =
  | "overdue"
  | "due_soon"
  | "blocked"
  | "stage_overdue"
  | "dependency"
  | "schedule_risk"
  | "unassigned"
  | "overload";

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
  blocked: { label: "Bloqueado", severity: "high" },
  due_soon: { label: "Vence pronto", severity: "medium" },
  stage_overdue: { label: "Etapa retrasada", severity: "medium" },
  dependency: { label: "Dependencia pendiente", severity: "medium" },
  schedule_risk: { label: "Planificación fuera de plazo", severity: "medium" },
  overload: { label: "Sobrecarga", severity: "medium" },
  unassigned: { label: "Sin responsable", severity: "low" },
};

export interface AlertResourceInput {
  id: string;
  code: string;
  title: string;
  statusCategory: StatusCategory;
  dueDate: ISODate | null;
  blockedBy: number;
}

export interface AlertStageInput {
  resourceId: string;
  name: string;
  state: string;
  assigneeId: string | null;
  roleId: string | null;
  plannedEnd: ISODate | null;
  isCurrent: boolean;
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
  stages: AlertStageInput[];
  users: AlertUserInput[];
}): Alert[] {
  const { today, alertDays } = input;
  const alerts: Alert[] = [];
  const soonLimit = addDaysISO(today, alertDays);
  const stagesByResource = new Map<string, AlertStageInput[]>();
  for (const st of input.stages) {
    stagesByResource.set(st.resourceId, [...(stagesByResource.get(st.resourceId) ?? []), st]);
  }

  for (const r of input.resources) {
    if (CLOSED_CATEGORIES.includes(r.statusCategory)) continue;
    const label = `${r.code} · ${r.title}`;
    const stages = stagesByResource.get(r.id) ?? [];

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

    if (r.statusCategory === "blocked") {
      alerts.push({
        id: `blocked:${r.id}`,
        kind: "blocked",
        severity: "high",
        title: label,
        detail: "El recurso está marcado como bloqueado",
        resourceId: r.id,
        date: r.dueDate,
      });
    }

    if (r.blockedBy > 0 && r.statusCategory !== "backlog") {
      alerts.push({
        id: `dep:${r.id}`,
        kind: "dependency",
        severity: "medium",
        title: label,
        detail: `Depende de ${r.blockedBy} ${r.blockedBy === 1 ? "recurso no entregado" : "recursos no entregados"}`,
        resourceId: r.id,
        date: r.dueDate,
      });
    }

    for (const st of stages) {
      if (st.state === "in_progress" && st.plannedEnd && st.plannedEnd < today) {
        const late = daysBetween(st.plannedEnd, today);
        alerts.push({
          id: `stage:${r.id}:${st.name}`,
          kind: "stage_overdue",
          severity: "medium",
          title: label,
          detail: `«${st.name}» debía terminar hace ${late} ${late === 1 ? "día" : "días"}`,
          resourceId: r.id,
          date: st.plannedEnd,
        });
      }
    }

    const lastPlanned = stages
      .filter((s) => s.state !== "skipped")
      .reduce<ISODate | null>((max, s) => (s.plannedEnd && (!max || s.plannedEnd > max) ? s.plannedEnd : max), null);
    if (r.dueDate && lastPlanned && lastPlanned > r.dueDate && r.dueDate >= today) {
      alerts.push({
        id: `risk:${r.id}`,
        kind: "schedule_risk",
        severity: "medium",
        title: label,
        detail: `La planificación termina ${daysBetween(r.dueDate, lastPlanned)} días después del deadline`,
        resourceId: r.id,
        date: r.dueDate,
      });
    }

    const current = stages.find((s) => s.isCurrent);
    if (current && current.roleId && !current.assigneeId && r.statusCategory !== "backlog") {
      alerts.push({
        id: `unassigned:${r.id}`,
        kind: "unassigned",
        severity: "low",
        title: label,
        detail: `La etapa «${current.name}» no tiene responsable`,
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
