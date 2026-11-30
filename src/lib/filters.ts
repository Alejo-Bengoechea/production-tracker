import { CHALLENGE_STATUSES, PRIORITIES, type ChallengeStatus, type Priority } from "@/db/schema";
import { CHALLENGE_DISPLAY_STATES, type ChallengeDisplayState } from "@/lib/domain/challenge-state";
import type { ViewKey } from "./constants";

/**
 * Filtros del tracker. Se representan en la URL para que las vistas sean enlazables.
 * Se usa tanto en el servidor (consulta) como en el cliente (barra de filtros).
 */
export interface ResourceFilters {
  q?: string;
  clients: string[];
  programs: string[];
  projects: string[];
  states: ChallengeDisplayState[];
  productionStatuses: ChallengeStatus[];
  workflows: string[];
  assignees: string[];
  types: string[];
  priorities: Priority[];
  due?: DueFilter;
  from?: string;
  to?: string;
  hideClosed: boolean;
}

export const DUE_FILTERS = [
  { value: "vencidos", label: "Vencidos" },
  { value: "hoy", label: "Vencen hoy" },
  { value: "semana", label: "Próximos 7 días" },
  { value: "mes", label: "Próximos 30 días" },
  { value: "sin-fecha", label: "Sin deadline" },
] as const;
export type DueFilter = (typeof DUE_FILTERS)[number]["value"];

export const FILTER_PARAM = {
  q: "q",
  clients: "cliente",
  programs: "programa",
  projects: "proyecto",
  states: "estado",
  productionStatuses: "produccion",
  workflows: "flujo",
  assignees: "responsable",
  types: "tipo",
  priorities: "prioridad",
  due: "plazo",
  from: "desde",
  to: "hasta",
  hideClosed: "cerrados",
} as const;

type RawParams = Record<string, string | string[] | undefined>;

function list(value: string | string[] | undefined): string[] {
  if (!value) return [];
  const raw = Array.isArray(value) ? value.join(",") : value;
  return raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function single(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  const v = Array.isArray(value) ? value[0] : value;
  return v?.trim() || undefined;
}

export function parseFilters(params: RawParams): ResourceFilters {
  const due = single(params[FILTER_PARAM.due]);
  return {
    q: single(params[FILTER_PARAM.q]),
    clients: list(params[FILTER_PARAM.clients]),
    programs: list(params[FILTER_PARAM.programs]),
    projects: list(params[FILTER_PARAM.projects]),
    states: list(params[FILTER_PARAM.states]).filter((s): s is ChallengeDisplayState =>
      (CHALLENGE_DISPLAY_STATES as readonly string[]).includes(s),
    ),
    productionStatuses: list(params[FILTER_PARAM.productionStatuses]).filter((s): s is ChallengeStatus =>
      (CHALLENGE_STATUSES as readonly string[]).includes(s)),
    workflows: list(params[FILTER_PARAM.workflows]),
    assignees: list(params[FILTER_PARAM.assignees]),
    types: list(params[FILTER_PARAM.types]),
    priorities: list(params[FILTER_PARAM.priorities]).filter((p): p is Priority =>
      (PRIORITIES as readonly string[]).includes(p),
    ),
    due: DUE_FILTERS.some((d) => d.value === due) ? (due as DueFilter) : undefined,
    from: single(params[FILTER_PARAM.from]),
    to: single(params[FILTER_PARAM.to]),
    hideClosed: single(params[FILTER_PARAM.hideClosed]) === "ocultar",
  };
}

export function countActiveFilters(f: ResourceFilters): number {
  return (
    (f.q ? 1 : 0) +
    f.clients.length +
    f.programs.length +
    f.projects.length +
    f.states.length +
    f.productionStatuses.length +
    f.workflows.length +
    f.assignees.length +
    f.types.length +
    f.priorities.length +
    (f.due ? 1 : 0) +
    (f.from || f.to ? 1 : 0) +
    (f.hideClosed ? 1 : 0)
  );
}

export function parseView(value: string | string[] | undefined): ViewKey {
  const v = single(value);
  return v === "tabla" || v === "calendario" || v === "cronograma" ? v : "tracker";
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  return single(value);
}
