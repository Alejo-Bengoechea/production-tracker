import type { Activity } from "@/db/schema";
import { formatDate, isISODate } from "./domain/dates";

const FIELD_LABELS: Record<string, string> = {
  title: "el título",
  description: "la descripción",
  type: "el tipo",
  program: "el programa",
  project: "el proyecto",
  status: "el estado",
  priority: "la prioridad",
  language: "el idioma",
  duration: "la duración",
  hours: "las horas estimadas",
  requestedAt: "la fecha de solicitud",
  startDate: "la fecha de inicio",
  dueDate: "el deadline",
  deliveredAt: "la fecha de entrega",
  externalCode: "el código externo",
  tags: "las etiquetas",
  version: "la versión",
  code: "el código",
  workflow: "el flujo",
  stage: "la etapa",
};

const ENTITY_NOUNS: Record<string, string> = {
  program: "el programa",
  project: "el proyecto",
  client: "el cliente",
  user: "el usuario",
  role: "el rol",
  status: "el estado",
  workflow: "el flujo",
  type: "el tipo de recurso",
  settings: "los ajustes generales",
};

const VERBS: Record<string, string> = { created: "creó", updated: "actualizó", deleted: "eliminó" };

function fieldLabel(field: string | null): string {
  if (!field) return "un campo";
  if (field.startsWith("assignee:")) return `el responsable ${field.slice(9)}`;
  if (field.startsWith("stage:")) return `la etapa «${field.slice(6)}»`;
  return FIELD_LABELS[field] ?? field;
}

function value(v: string | null): string {
  if (!v) return "—";
  return isISODate(v) ? formatDate(v, "d MMM yyyy") : v;
}

export type ActivityTone = "default" | "status" | "stage" | "comment" | "danger" | "assign";

/** Convierte un registro de actividad en una frase legible (sin el sujeto). */
export function describeActivity(a: Pick<Activity, "action" | "field" | "fromValue" | "toValue" | "entityType" | "entityLabel">): {
  text: string;
  tone: ActivityTone;
} {
  if (a.entityType !== "resource") {
    const noun = ENTITY_NOUNS[a.entityType] ?? a.entityType;
    return {
      text: `${VERBS[a.action] ?? a.action} ${noun}${a.entityLabel ? ` «${a.entityLabel}»` : ""}`,
      tone: a.action === "deleted" ? "danger" : "default",
    };
  }
  switch (a.action) {
    case "created":
      return { text: "creó el recurso", tone: "default" };
    case "duplicated":
      return { text: "creó el recurso como copia de otro", tone: "default" };
    case "deleted":
      return { text: `eliminó el recurso «${a.fromValue ?? a.entityLabel}»`, tone: "danger" };
    case "commented":
      return { text: `comentó: «${a.toValue ?? ""}»`, tone: "comment" };
    case "stage_started":
      return { text: `inició la etapa «${a.toValue}»`, tone: "stage" };
    case "stage_completed":
      return { text: `completó la etapa «${a.toValue}»`, tone: "stage" };
    case "stage_reopened":
      return { text: `reabrió la etapa «${a.toValue}»`, tone: "stage" };
    case "stage_skipped":
      return { text: `omitió la etapa «${a.toValue}»`, tone: "stage" };
    case "dependency_added":
      return { text: `añadió la dependencia ${a.toValue}`, tone: "default" };
    case "dependency_removed":
      return { text: `quitó la dependencia ${a.fromValue}`, tone: "default" };
    case "replanned":
      return { text: `replanificó las etapas (${a.toValue})`, tone: "stage" };
    case "assigned": {
      const label = fieldLabel(a.field);
      if (!a.toValue) return { text: `quitó a ${a.fromValue ?? "—"} como ${label.replace(/^el |^la /, "")}`, tone: "assign" };
      return { text: `asignó ${label} a ${a.toValue}`, tone: "assign" };
    }
    case "updated": {
      const label = fieldLabel(a.field);
      const tone: ActivityTone = a.field === "status" ? "status" : a.field === "stage" ? "stage" : "default";
      if (a.field === "description") return { text: "editó la descripción", tone };
      if (!a.fromValue) return { text: `estableció ${label} en ${value(a.toValue)}`, tone };
      if (!a.toValue) return { text: `quitó ${label} (${value(a.fromValue)})`, tone };
      return { text: `cambió ${label} de ${value(a.fromValue)} a ${value(a.toValue)}`, tone };
    }
    default:
      return { text: a.action, tone: "default" };
  }
}
