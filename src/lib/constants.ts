import type { AccessLevel, EntityState, PeopleCategory, Priority } from "@/db/schema";
import type { ChallengeDisplayState } from "@/lib/domain/challenge-state";

export const APP_NAME = "LearnOps";
export const CHALLENGE_VERSION_PATTERN = "[1-9][0-9]{0,19}";
export const CHALLENGE_VERSION_RE = new RegExp(`^${CHALLENGE_VERSION_PATTERN}$`);

export const PRIORITY_META: Record<Priority, { label: string; color: string; rank: number }> = {
  urgent: { label: "Urgente", color: "#ef4444", rank: 0 },
  high: { label: "Alta", color: "#f97316", rank: 1 },
  medium: { label: "Media", color: "#eab308", rank: 2 },
  low: { label: "Baja", color: "#3b82f6", rank: 3 },
  none: { label: "Sin prioridad", color: "#a1a1aa", rank: 4 },
};

export const ACCESS_META: Record<AccessLevel, { label: string; description: string }> = {
  superadmin: { label: "Superadmin", description: "Acceso completo y gestión de superadministradores" },
  admin: { label: "Admin", description: "Gestiona la configuración y los usuarios de acceso inferior" },
  manager: { label: "Manager", description: "Crea y edita challenges, programas y comentarios" },
  member: { label: "Member", description: "Consulta y comenta en los challenges" },
  viewer: { label: "Viewer", description: "Consulta y acciones de cuenta personal" },
};

export const PEOPLE_CATEGORY_META: Record<PeopleCategory, { label: string }> = {
  DI: { label: "Diseño instruccional" },
  DG: { label: "Diseño gráfico" },
  QA: { label: "Control de calidad" },
  client: { label: "Cliente" },
};

export const ENTITY_STATE_META: Record<EntityState, { label: string; color: string }> = {
  active: { label: "Activo", color: "#22c55e" },
  inactive: { label: "Inactivo", color: "#ef4444" },
  archived: { label: "Archivado", color: "#a1a1aa" },
};

export const CHALLENGE_STATE_META: Record<ChallengeDisplayState, { label: string; color: string }> = {
  ...ENTITY_STATE_META,
  in_production: { label: "En producción", color: "#3b82f6" },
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
  { value: "tracker", label: "Tracker" },
  { value: "tabla", label: "Tabla" },
  { value: "calendario", label: "Calendario" },
  { value: "cronograma", label: "Gantt" },
] as const;
export type ViewKey = (typeof VIEWS)[number]["value"];
