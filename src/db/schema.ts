import { sql } from "drizzle-orm";
import { OFFER_CURRENCIES, OFFER_STATES, SERVICE_SIZES, SERVICE_WORKSPACES } from "@/lib/finance";
import type { WorkflowStage } from "@/lib/domain/workflow-definition";
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * Convenciones:
 * - IDs de texto (UUID).
 * - Fechas de calendario como texto ISO `YYYY-MM-DD` (sin zona horaria).
 * - Marcas de tiempo como enteros en milisegundos (`timestamp_ms`).
 */

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

export const ACCESS_LEVELS = ["superadmin", "admin", "manager", "member", "viewer"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/** Personas asignables sin acceso a la aplicación (no son usuarios reales). */
export const PEOPLE_CATEGORIES = ["DI", "DG", "QA", "client"] as const;
export type PeopleCategory = (typeof PEOPLE_CATEGORIES)[number];

export const PRIORITIES = ["urgent", "high", "medium", "low", "none"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ENTITY_STATES = ["active", "inactive", "archived"] as const;
export type EntityState = (typeof ENTITY_STATES)[number];
export const PROGRAM_STATES = ["active", "archived"] as const;
export type ProgramState = (typeof PROGRAM_STATES)[number];

// ─── Equipo ──────────────────────────────────────────────────────────────────

export const roles = sqliteTable("roles", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  color: text("color").notNull().default("#6366f1"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const userRoles = sqliteTable("user_roles", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  defaultAccess: text("default_access", { enum: ACCESS_LEVELS }).notNull().default("viewer"),
});
export type UserRole = typeof userRoles.$inferSelect;

export const personRoles = sqliteTable("person_roles", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
});
export type PersonRole = typeof personRoles.$inferSelect;

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  /** Nombre completo para mostrar (nombre + apellido). */
  name: text("name").notNull(),
  firstName: text("first_name").notNull().default(""),
  lastName: text("last_name").notNull().default(""),
  email: text("email").unique(),
  kind: text("kind", { enum: ["account", "reference"] }).notNull().default("account"),
  isDummy: integer("is_dummy", { mode: "boolean" }).notNull().default(false),
  /** Se incrementa al cambiar la foto; sirve para invalidar la caché del navegador. */
  photoVersion: integer("photo_version").notNull().default(0),
  roleId: text("role_id").references(() => roles.id, { onDelete: "set null" }),
  userRoleId: text("user_role_id").references(() => userRoles.id, { onDelete: "restrict" }),
  access: text("access", { enum: ACCESS_LEVELS }).notNull().default("manager"),
  capacityHours: real("capacity_hours").notNull().default(35),
  color: text("color").notNull().default("#64748b"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

/** Personas asignables (DI, DG, QA, Cliente) que nunca inician sesión. */
export const people = sqliteTable("people", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category", { enum: PEOPLE_CATEGORIES }).notNull(),
  personRoleId: text("person_role_id").references(() => personRoles.id, { onDelete: "restrict" }),
  color: text("color").notNull().default("#64748b"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});
export type Person = typeof people.$inferSelect;

export const VACATION_STATUSES = ["pending", "approved", "rejected"] as const;
export type VacationStatus = (typeof VACATION_STATUSES)[number];

export const vacations = sqliteTable("vacations", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  personId: text("person_id").references(() => people.id, { onDelete: "cascade" }),
  start: text("start").notNull(),
  end: text("end").notNull(),
  status: text("status", { enum: VACATION_STATUSES }).notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [
  check("vacations_one_owner", sql`(${t.userId} is null) <> (${t.personId} is null)`),
  check("vacations_date_order", sql`${t.start} <= ${t.end}`),
  check("vacations_valid_status", sql`${t.status} in ('pending', 'approved', 'rejected')`),
  index("vacations_user_idx").on(t.userId),
  index("vacations_person_idx").on(t.personId),
]);

export const accountCredentials = sqliteTable("account_credentials", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
});

export const accountSessions = sqliteTable("account_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  // Preserve the read-only flag even if the simulated account is removed.
  previewUserId: text("preview_user_id"),
  dummyUserId: text("dummy_user_id"),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
}, (t) => [index("account_sessions_user_idx").on(t.userId)]);

/** Foto de perfil (data URL) separada de users para no viajar en cada consulta. */
export const userPhotos = sqliteTable("user_photos", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  data: text("data").notNull(),
});

// ─── Catálogo ────────────────────────────────────────────────────────────────

export const clients = sqliteTable("clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  color: text("color").notNull().default("#f59e0b"),
  contact: text("contact"),
  state: text("state", { enum: ENTITY_STATES }).notNull().default("active"),
  createdAt: createdAt(),
});

export const financeServices = sqliteTable("finance_services", {
  id: text("id").primaryKey(),
  clientId: text("client_id").notNull().references(() => clients.id, { onDelete: "restrict" }),
  service: text("service").notNull().references(() => personRoles.id, { onDelete: "restrict" }),
  collaboratorId: text("collaborator_id").references(() => people.id, { onDelete: "set null" }),
  workspace: text("workspace", { enum: SERVICE_WORKSPACES }).notNull().default("Pendiente"),
  product: text("product").notNull(),
  challengeId: text("challenge_id").references(() => resources.id, { onDelete: "set null" }),
  assigned: text("assigned"),
  charged: text("charged"),
  size: text("size", { enum: SERVICE_SIZES }),
  createdAt: createdAt(),
}, (t) => [index("finance_services_client_idx").on(t.clientId), index("finance_services_challenge_idx").on(t.challengeId)]);

export const workspaceProjects = sqliteTable("workspace_projects", {
  code: text("code").primaryKey().notNull(),
});

export const financeOffers = sqliteTable("finance_offers", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull().unique(),
  product: text("product").notNull(),
  challengeId: text("challenge_id").references(() => resources.id, { onDelete: "set null" }),
  priceCents: integer("price_cents").notNull(),
  currency: text("currency", { enum: OFFER_CURRENCIES }).notNull().default("EUR"),
  workspaceId: text("workspace_id"),
  status: text("status", { enum: OFFER_STATES }).notNull().default("Pendiente de enviar"),
  comments: text("comments"),
  createdAt: createdAt(),
});

/** Flujos de producción con etapas y pasos en orden de ejecución. */
export const workflows = sqliteTable("workflows", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  stages: text("stages", { mode: "json" }).$type<WorkflowStage[]>().notNull().default(sql`'[]'`),
  createdAt: createdAt(),
});

export const resourceTypes = sqliteTable("resource_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Generado a partir del nombre; se usa internamente en la codificación de recursos. */
  code: text("code").notNull().unique(),
  icon: text("icon").notNull().default("file"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

// ─── Programas ───────────────────────────────────────────────────────────────

export const programs = sqliteTable(
  "programs",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    code: text("code").notNull().unique(),
    color: text("color").notNull().default("#3b82f6"),
    state: text("state", { enum: PROGRAM_STATES }).notNull().default("active"),
    defaultChallengeCode: text("default_challenge_code"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("programs_client_idx").on(t.clientId)],
);

export const PROGRAM_RESPONSIBLE_SIDES = ["NTX", "AMZ"] as const;
export type ProgramResponsibleSide = (typeof PROGRAM_RESPONSIBLE_SIDES)[number];

/** Responsables del programa: uno o más por NETEX (usuario del sistema) y por AMZ (nombre libre). */
export const programResponsibles = sqliteTable(
  "program_responsibles",
  {
    id: text("id").primaryKey(),
    programId: text("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    side: text("side", { enum: PROGRAM_RESPONSIBLE_SIDES }).notNull(),
    /** Solo para side = NTX: usuario real del equipo. */
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** Solo para side = AMZ: nombre libre (no es usuario del sistema). */
    name: text("name"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("program_responsibles_program_idx").on(t.programId)],
);

export type ProgramResponsible = typeof programResponsibles.$inferSelect;

export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    programId: text("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    description: text("description"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    state: text("state", { enum: ENTITY_STATES }).notNull().default("active"),
    createdAt: createdAt(),
  },
  (t) => [
    index("projects_program_idx").on(t.programId),
    uniqueIndex("projects_program_code_uq").on(t.programId, t.code),
  ],
);

// ─── Recursos ────────────────────────────────────────────────────────────────

export const resources = sqliteTable(
  "resources",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    seq: integer("seq").notNull(),
    externalCode: text("external_code"),
    title: text("title").notNull(),
    description: text("description"),
    typeId: text("type_id")
      .notNull()
      .references(() => resourceTypes.id, { onDelete: "restrict" }),
    additionalTypeIds: text("additional_type_ids", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    programId: text("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "restrict" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    journeyOrder: integer("journey_order"),
    workflowId: text("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "restrict" }),
    state: text("state", { enum: ENTITY_STATES }).notNull().default("active"),
    priority: text("priority", { enum: PRIORITIES }).notNull().default("medium"),
    languages: text("languages", { mode: "json" }).$type<string[]>().notNull().default(sql`'["es"]'`),
    durationMinutes: integer("duration_minutes"),
    estimatedHours: real("estimated_hours").notNull().default(0),
    version: text("version").notNull().default("1.0"),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    linkBasecamp: text("link_basecamp"),
    linkKanbanize: text("link_kanbanize"),
    linkSharepoint: text("link_sharepoint"),
    requestedAt: text("requested_at"),
    startDate: text("start_date"),
    dueDate: text("due_date"),
    deliveredAt: text("delivered_at"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    index("resources_program_idx").on(t.programId),
    index("resources_project_idx").on(t.projectId),
    index("resources_state_idx").on(t.state),
    index("resources_due_idx").on(t.dueDate),
  ],
);

export const resourceAssignments = sqliteTable(
  "resource_assignments",
  {
    resourceId: text("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.resourceId, t.roleId] }),
    index("assignments_user_idx").on(t.userId),
  ],
);

export const resourceDependencies = sqliteTable(
  "resource_dependencies",
  {
    resourceId: text("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    dependsOnId: text("depends_on_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.resourceId, t.dependsOnId] })],
);

export const comments = sqliteTable(
  "comments",
  {
    id: text("id").primaryKey(),
    resourceId: text("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_resource_idx").on(t.resourceId)],
);

export const activities = sqliteTable(
  "activities",
  {
    id: text("id").primaryKey(),
    resourceId: text("resource_id").references(() => resources.id, { onDelete: "set null" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    entityLabel: text("entity_label"),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    field: text("field"),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    createdAt: createdAt(),
  },
  (t) => [
    index("activities_resource_idx").on(t.resourceId),
    index("activities_created_idx").on(t.createdAt),
  ],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});

export const savedViews = sqliteTable(
  "saved_views",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    query: text("query").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("saved_views_user_idx").on(t.userId)],
);

export type Role = typeof roles.$inferSelect;
export type User = typeof users.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type ResourceType = typeof resourceTypes.$inferSelect;
export type Workflow = typeof workflows.$inferSelect;
export type Resource = typeof resources.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type SavedView = typeof savedViews.$inferSelect;

// ─── Tracker de challenges (pipeline NTX ↔ AMZ) ──────────────────────────────

export const CHALLENGE_STATUSES = ["backlog", "todo", "wip", "stopper", "done"] as const;
export type ChallengeStatus = (typeof CHALLENGE_STATUSES)[number];

/** Programas del tracker de challenges (distintos de los `programs` de clientes). */
export const CHALLENGE_PROGRAMS = ["AMZL", "EUCF", "LEAN"] as const;
export type ChallengeProgram = (typeof CHALLENGE_PROGRAMS)[number];

export const CHALLENGE_PROJECTS = {
  AMZL: ["SME", "Talent Boost", "Accelerate", "PEx", "T3"],
  EUCF: ["SME Gold"],
  LEAN: ["ITOL", "LPI", "LPII", "Yellow belt", "Green belt", "Black belt"],
} as const;
export const CHALLENGE_PROJECT_VALUES = [
  ...CHALLENGE_PROJECTS.AMZL,
  ...CHALLENGE_PROJECTS.EUCF,
  ...CHALLENGE_PROJECTS.LEAN,
] as const;
export type ChallengeProject = (typeof CHALLENGE_PROJECT_VALUES)[number];

export const challenges = sqliteTable("challenges", {
  id: text("id").primaryKey(),
  resourceId: text("resource_id").unique().references(() => resources.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  program: text("program", { enum: CHALLENGE_PROGRAMS }).notNull().default("AMZL"),
  project: text("project", { enum: CHALLENGE_PROJECT_VALUES }),
  /** El catálogo conserva el challenge aunque se quite de la vista Tracker. */
  inTracker: integer("in_tracker", { mode: "boolean" }).notNull().default(false),
  status: text("status", { enum: CHALLENGE_STATUSES }).notNull().default("todo"),
  diId: text("di_id").references(() => people.id, { onDelete: "set null" }),
  diUserId: text("di_user_id").references(() => users.id, { onDelete: "set null" }),
  pmId: text("pm_id").references(() => users.id, { onDelete: "set null" }),
  dgId: text("dg_id").references(() => people.id, { onDelete: "set null" }),
  dgUserId: text("dg_user_id").references(() => users.id, { onDelete: "set null" }),
  qaId: text("qa_id").references(() => people.id, { onDelete: "set null" }),
  qaUserId: text("qa_user_id").references(() => users.id, { onDelete: "set null" }),
  /** Fecha inicial (AMZ Storyboard). El resto de hitos se calcula a partir de ella. */
  startDate: text("start_date"),
  /** Fecha real en la que el challenge pasó a DONE. */
  completedAt: text("completed_at"),
  /** Ajustes manuales por hito: { claveHito: "YYYY-MM-DD" }. */
  overrides: text("overrides", { mode: "json" }).$type<Record<string, string>>().notNull().default(sql`'{}'`),
  releaseWeek: integer("release_week"),
  distributed: integer("distributed", { mode: "boolean" }).notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export type Challenge = typeof challenges.$inferSelect;
