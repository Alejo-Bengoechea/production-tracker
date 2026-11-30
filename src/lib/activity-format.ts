import type { Activity } from "@/db/schema";
import { formatDate, isISODate } from "./domain/dates";

const FIELD_LABELS: Record<string, string> = {
  title: "el título",
  description: "la descripción",
  type: "el tipo",
  program: "el programa",
  project: "el journey",
  status: "el estado",
  priority: "la prioridad",
  languages: "los idiomas",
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
  project: "el journey",
  client: "el cliente",
  user: "el usuario",
  role: "el rol",
  status: "el estado",
  workflow: "el flujo",
  type: "el tipo de challenge",
  settings: "los ajustes generales",
  challenge: "el challenge",
};

const CHALLENGE_FIELDS: Record<string, string> = {
  name: "el nombre",
  program: "el programa",
  project: "el journey",
  status: "el status",
  startDate: "la fecha inicial",
  release: "la semana de release",
  distributed: "«distributed»",
  DI: "el DI",
  PM: "el PM",
  DG: "el DG",
  QA: "el QA",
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
  if (a.entityType === "challenge" && a.action === "tracker_added") {
    return { text: `agregó el challenge «${a.entityLabel}» al tracker`, tone: "default" };
  }
  if (a.entityType === "challenge" && a.action === "tracker_removed") {
    return { text: `quitó el challenge «${a.entityLabel}» del tracker`, tone: "default" };
  }
  if (a.entityType === "challenge" && a.action === "updated" && a.field) {
    const label = a.field.startsWith("milestone:")
      ? `la fecha de «${a.field.slice(10)}»`
      : (CHALLENGE_FIELDS[a.field] ?? a.field);
    return {
      text: `cambió ${label} de «${a.entityLabel}» de ${value(a.fromValue)} a ${value(a.toValue)}`,
      tone: a.field === "status" ? "status" : "default",
    };
  }
  if (a.entityType !== "resource") {
    const noun = ENTITY_NOUNS[a.entityType] ?? a.entityType;
    return {
      text: `${VERBS[a.action] ?? a.action} ${noun}${a.entityLabel ? ` «${a.entityLabel}»` : ""}`,
      tone: a.action === "deleted" ? "danger" : "default",
    };
  }
  switch (a.action) {
    case "created":
      return { text: "creó el challenge", tone: "default" };
    case "duplicated":
      return { text: "creó el challenge como copia de otro", tone: "default" };
    case "deleted":
      return { text: `eliminó el challenge «${a.fromValue ?? a.entityLabel}»`, tone: "danger" };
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
