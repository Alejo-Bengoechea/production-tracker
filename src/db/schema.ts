import { sql } from "drizzle-orm";
import {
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

export const ACCESS_LEVELS = ["admin", "editor", "viewer"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const STATUS_CATEGORIES = [
  "backlog",
  "unstarted",
  "started",
  "review",
  "blocked",
  "completed",
  "canceled",
] as const;
export type StatusCategory = (typeof STATUS_CATEGORIES)[number];

export const PRIORITIES = ["urgent", "high", "medium", "low", "none"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const STAGE_STATES = ["pending", "in_progress", "done", "skipped"] as const;
export type StageState = (typeof STAGE_STATES)[number];

export const ENTITY_STATES = ["active", "paused", "archived"] as const;
export type EntityState = (typeof ENTITY_STATES)[number];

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

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  roleId: text("role_id").references(() => roles.id, { onDelete: "set null" }),
  access: text("access", { enum: ACCESS_LEVELS }).notNull().default("editor"),
  capacityHours: real("capacity_hours").notNull().default(35),
  color: text("color").notNull().default("#64748b"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

// ─── Catálogo ────────────────────────────────────────────────────────────────

export const statuses = sqliteTable("statuses", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  category: text("category", { enum: STATUS_CATEGORIES }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const clients = sqliteTable("clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  color: text("color").notNull().default("#f59e0b"),
  contact: text("contact"),
  createdAt: createdAt(),
});

export const workflows = sqliteTable("workflows", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const workflowStages = sqliteTable(
  "workflow_stages",
  {
    id: text("id").primaryKey(),
    workflowId: text("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    roleId: text("role_id").references(() => roles.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    durationDays: integer("duration_days").notNull().default(2),
    color: text("color").notNull().default("#94a3b8"),
    createdAt: createdAt(),
  },
  (t) => [index("workflow_stages_workflow_idx").on(t.workflowId)],
);

export const resourceTypes = sqliteTable("resource_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  icon: text("icon").notNull().default("file"),
  defaultHours: real("default_hours").notNull().default(20),
  defaultWorkflowId: text("default_workflow_id").references(() => workflows.id, {
    onDelete: "set null",
  }),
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
    description: text("description"),
    color: text("color").notNull().default("#3b82f6"),
    state: text("state", { enum: ENTITY_STATES }).notNull().default("active"),
    ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("programs_client_idx").on(t.clientId)],
);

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
    programId: text("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "restrict" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    workflowId: text("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "restrict" }),
    currentStageId: text("current_stage_id").references(() => workflowStages.id, {
      onDelete: "set null",
    }),
    statusId: text("status_id")
      .notNull()
      .references(() => statuses.id, { onDelete: "restrict" }),
    priority: text("priority", { enum: PRIORITIES }).notNull().default("medium"),
    language: text("language").notNull().default("es"),
    durationMinutes: integer("duration_minutes"),
    estimatedHours: real("estimated_hours").notNull().default(0),
    version: text("version").notNull().default("1.0"),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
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
    index("resources_status_idx").on(t.statusId),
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

export const resourceStages = sqliteTable(
  "resource_stages",
  {
    id: text("id").primaryKey(),
    resourceId: text("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    stageId: text("stage_id")
      .notNull()
      .references(() => workflowStages.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    state: text("state", { enum: STAGE_STATES }).notNull().default("pending"),
    assigneeId: text("assignee_id").references(() => users.id, { onDelete: "set null" }),
    plannedStart: text("planned_start"),
    plannedEnd: text("planned_end"),
    estimatedHours: real("estimated_hours").notNull().default(0),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("resource_stages_resource_idx").on(t.resourceId),
    index("resource_stages_assignee_idx").on(t.assigneeId),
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
export type Status = typeof statuses.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type ResourceType = typeof resourceTypes.$inferSelect;
export type Workflow = typeof workflows.$inferSelect;
export type WorkflowStage = typeof workflowStages.$inferSelect;
export type Resource = typeof resources.$inferSelect;
export type ResourceStage = typeof resourceStages.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type SavedView = typeof savedViews.$inferSelect;
