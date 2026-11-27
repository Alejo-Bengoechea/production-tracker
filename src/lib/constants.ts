import type {
  AccessLevel,
  EntityState,
  Priority,
  StageState,
  StatusCategory,
} from "@/db/schema";

export const APP_NAME = "LearnOps";

export const PRIORITY_META: Record<Priority, { label: string; color: string; rank: number }> = {
  urgent: { label: "Urgente", color: "#ef4444", rank: 0 },
  high: { label: "Alta", color: "#f97316", rank: 1 },
  medium: { label: "Media", color: "#eab308", rank: 2 },
  low: { label: "Baja", color: "#3b82f6", rank: 3 },
  none: { label: "Sin prioridad", color: "#a1a1aa", rank: 4 },
};

export const STATUS_CATEGORY_META: Record<StatusCategory, { label: string; description: string }> = {
  backlog: { label: "Backlog", description: "Solicitado, aún sin planificar" },
  unstarted: { label: "Por iniciar", description: "Planificado, sin comenzar" },
  started: { label: "En curso", description: "En producción" },
  review: { label: "En revisión", description: "Revisión interna o del cliente" },
  blocked: { label: "Bloqueado", description: "Detenido por un impedimento" },
  completed: { label: "Completado", description: "Entregado al cliente" },
  canceled: { label: "Cancelado", description: "Descartado" },
};

/** Categorías que cuentan como trabajo cerrado. */
export const CLOSED_CATEGORIES: StatusCategory[] = ["completed", "canceled"];
export const ACTIVE_CATEGORIES: StatusCategory[] = ["unstarted", "started", "review", "blocked"];

export const STAGE_STATE_META: Record<StageState, { label: string; color: string }> = {
  pending: { label: "Pendiente", color: "#a1a1aa" },
  in_progress: { label: "En curso", color: "#3b82f6" },
  done: { label: "Completada", color: "#22c55e" },
  skipped: { label: "Omitida", color: "#d4d4d8" },
};

export const ACCESS_META: Record<AccessLevel, { label: string; description: string }> = {
  admin: { label: "Administrador", description: "Acceso total, incluida la configuración" },
  editor: { label: "Editor", description: "Crea y edita recursos, programas y comentarios" },
  viewer: { label: "Lector", description: "Solo consulta" },
};

export const ENTITY_STATE_META: Record<EntityState, { label: string; color: string }> = {
  active: { label: "Activo", color: "#22c55e" },
  paused: { label: "En pausa", color: "#eab308" },
  archived: { label: "Archivado", color: "#a1a1aa" },
};

export const LANGUAGES: { value: string; label: string }[] = [
  { value: "es", label: "Español" },
  { value: "en", label: "Inglés" },
  { value: "fr", label: "Francés" },
  { value: "de", label: "Alemán" },
  { value: "it", label: "Italiano" },
  { value: "pt", label: "Portugués" },
  { value: "pl", label: "Polaco" },
  { value: "multi", label: "Multilingüe" },
];

export const PALETTE = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#eab308",
  "#84cc16",
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#3b82f6",
  "#64748b",
  "#a1a1aa",
];

export const RESOURCE_TYPE_ICONS = [
  "monitor-play",
  "video",
  "zap",
  "image",
  "clipboard-check",
  "file-text",
  "presentation",
  "headphones",
  "gamepad",
  "file",
] as const;

export const VIEWS = [
  { value: "tabla", label: "Tabla" },
  { value: "kanban", label: "Kanban" },
  { value: "calendario", label: "Calendario" },
  { value: "cronograma", label: "Cronograma" },
] as const;
export type ViewKey = (typeof VIEWS)[number]["value"];
