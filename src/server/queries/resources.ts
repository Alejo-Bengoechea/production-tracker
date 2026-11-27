import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  like,
  lt,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { cache } from "react";
import { db } from "@/db";
import {
  activities,
  comments,
  programs,
  resourceAssignments,
  resourceDependencies,
  resources,
  resourceStages,
  statuses,
  workflowStages,
  type StatusCategory,
} from "@/db/schema";
import { CLOSED_CATEGORIES } from "@/lib/constants";
import { addDaysISO } from "@/lib/domain/dates";
import type { ResourceFilters } from "@/lib/filters";
import { requestToday } from "../request";

export interface ResourceRow {
  id: string;
  code: string;
  title: string;
  externalCode: string | null;
  typeId: string;
  programId: string;
  projectId: string | null;
  clientId: string;
  workflowId: string;
  currentStageId: string | null;
  statusId: string;
  statusCategory: StatusCategory;
  priority: (typeof resources.$inferSelect)["priority"];
  language: string;
  durationMinutes: number | null;
  estimatedHours: number;
  version: string;
  tags: string[];
  requestedAt: string | null;
  startDate: string | null;
  dueDate: string | null;
  deliveredAt: string | null;
  updatedAt: Date;
  /** roleId → userId */
  assignments: Record<string, string>;
  stagesDone: number;
  stagesTotal: number;
  progress: number;
  /** Dependencias aún no entregadas. */
  blockedBy: number;
  currentStageEnd: string | null;
}

function buildConditions(f: ResourceFilters, today: string): SQL[] {
  const conditions: SQL[] = [];
  if (f.q) {
    const term = `%${f.q.replace(/[%_]/g, "")}%`;
    conditions.push(
      or(
        like(resources.title, term),
        like(resources.code, term),
        like(resources.externalCode, term),
        like(resources.tags, term),
      )!,
    );
  }
  if (f.clients.length) conditions.push(inArray(programs.clientId, f.clients));
  if (f.programs.length) conditions.push(inArray(resources.programId, f.programs));
  if (f.projects.length) conditions.push(inArray(resources.projectId, f.projects));
  if (f.statuses.length) conditions.push(inArray(resources.statusId, f.statuses));
  if (f.types.length) conditions.push(inArray(resources.typeId, f.types));
  if (f.priorities.length) conditions.push(inArray(resources.priority, f.priorities));
  if (f.assignees.length) {
    conditions.push(
      inArray(
        resources.id,
        db
          .select({ id: resourceAssignments.resourceId })
          .from(resourceAssignments)
          .where(inArray(resourceAssignments.userId, f.assignees)),
      ),
    );
  }
  if (f.hideClosed) conditions.push(notInArray(statuses.category, CLOSED_CATEGORIES));
  const open = notInArray(statuses.category, CLOSED_CATEGORIES);
  switch (f.due) {
    case "vencidos":
      conditions.push(and(lt(resources.dueDate, today), open)!);
      break;
    case "hoy":
      conditions.push(eq(resources.dueDate, today));
      break;
    case "semana":
      conditions.push(and(gte(resources.dueDate, today), lte(resources.dueDate, addDaysISO(today, 7)))!);
      break;
    case "mes":
      conditions.push(and(gte(resources.dueDate, today), lte(resources.dueDate, addDaysISO(today, 30)))!);
      break;
    case "sin-fecha":
      conditions.push(isNull(resources.dueDate));
      break;
  }
  if (f.from) conditions.push(gte(resources.dueDate, f.from));
  if (f.to) conditions.push(lte(resources.dueDate, f.to));
  return conditions;
}

export const EMPTY_FILTERS: ResourceFilters = {
  clients: [],
  programs: [],
  projects: [],
  statuses: [],
  assignees: [],
  types: [],
  priorities: [],
  hideClosed: false,
};

export async function listResources(
  filters: ResourceFilters = EMPTY_FILTERS,
  options: { ids?: string[]; limit?: number } = {},
): Promise<ResourceRow[]> {
  const today = await requestToday();
  const conditions = buildConditions(filters, today);
  if (options.ids) conditions.push(inArray(resources.id, options.ids));

  const rows = await db
    .select({
      id: resources.id,
      code: resources.code,
      title: resources.title,
      externalCode: resources.externalCode,
      typeId: resources.typeId,
      programId: resources.programId,
      projectId: resources.projectId,
      clientId: programs.clientId,
      workflowId: resources.workflowId,
      currentStageId: resources.currentStageId,
      statusId: resources.statusId,
      statusCategory: statuses.category,
      priority: resources.priority,
      language: resources.language,
      durationMinutes: resources.durationMinutes,
      estimatedHours: resources.estimatedHours,
      version: resources.version,
      tags: resources.tags,
      requestedAt: resources.requestedAt,
      startDate: resources.startDate,
      dueDate: resources.dueDate,
      deliveredAt: resources.deliveredAt,
      updatedAt: resources.updatedAt,
    })
    .from(resources)
    .innerJoin(programs, eq(resources.programId, programs.id))
    .innerJoin(statuses, eq(resources.statusId, statuses.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(sql`${resources.dueDate} is null`, asc(resources.dueDate), asc(resources.code))
    .limit(options.limit ?? 2000);

  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);

  const depStatus = alias(statuses, "dep_status");
  const depResource = alias(resources, "dep_resource");
  const [assignmentRows, stageAgg, depRows] = await Promise.all([
    db.select().from(resourceAssignments).where(inArray(resourceAssignments.resourceId, ids)),
    db
      .select({
        resourceId: resourceStages.resourceId,
        done: sql<number>`sum(case when ${resourceStages.state} = 'done' then 1 else 0 end)`,
        total: sql<number>`sum(case when ${resourceStages.state} <> 'skipped' then 1 else 0 end)`,
      })
      .from(resourceStages)
      .where(inArray(resourceStages.resourceId, ids))
      .groupBy(resourceStages.resourceId),
    db
      .select({ resourceId: resourceDependencies.resourceId, category: depStatus.category })
      .from(resourceDependencies)
      .innerJoin(depResource, eq(resourceDependencies.dependsOnId, depResource.id))
      .innerJoin(depStatus, eq(depResource.statusId, depStatus.id))
      .where(inArray(resourceDependencies.resourceId, ids)),
  ]);

  const currentStageEnds = await db
    .select({
      resourceId: resourceStages.resourceId,
      stageId: resourceStages.stageId,
      plannedEnd: resourceStages.plannedEnd,
    })
    .from(resourceStages)
    .where(and(inArray(resourceStages.resourceId, ids), eq(resourceStages.state, "in_progress")));

  const assignments = new Map<string, Record<string, string>>();
  for (const a of assignmentRows) {
    const current = assignments.get(a.resourceId) ?? {};
    current[a.roleId] = a.userId;
    assignments.set(a.resourceId, current);
  }
  const aggs = new Map(stageAgg.map((s) => [s.resourceId, s]));
  const blocked = new Map<string, number>();
  for (const d of depRows) {
    if (d.category !== "completed" && d.category !== "canceled") {
      blocked.set(d.resourceId, (blocked.get(d.resourceId) ?? 0) + 1);
    }
  }
  const stageEnd = new Map(currentStageEnds.map((s) => [`${s.resourceId}:${s.stageId}`, s.plannedEnd]));

  return rows.map((r) => {
    const agg = aggs.get(r.id);
    const done = Number(agg?.done ?? 0);
    const total = Number(agg?.total ?? 0);
    const progress =
      r.statusCategory === "completed" ? 100 : total ? Math.round((done / total) * 100) : 0;
    return {
      ...r,
      assignments: assignments.get(r.id) ?? {},
      stagesDone: done,
      stagesTotal: total,
      progress,
      blockedBy: blocked.get(r.id) ?? 0,
      currentStageEnd: r.currentStageId ? (stageEnd.get(`${r.id}:${r.currentStageId}`) ?? null) : null,
    };
  });
}

export interface StageSegment {
  id: string;
  resourceId: string;
  stageId: string;
  name: string;
  color: string;
  roleId: string | null;
  state: (typeof resourceStages.$inferSelect)["state"];
  assigneeId: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  estimatedHours: number;
  startedAt: Date | null;
  completedAt: Date | null;
  sortOrder: number;
}

export async function listStagesFor(resourceIds?: string[]): Promise<StageSegment[]> {
  if (resourceIds && !resourceIds.length) return [];
  return db
    .select({
      id: resourceStages.id,
      resourceId: resourceStages.resourceId,
      stageId: resourceStages.stageId,
      name: workflowStages.name,
      color: workflowStages.color,
      roleId: workflowStages.roleId,
      state: resourceStages.state,
      assigneeId: resourceStages.assigneeId,
      plannedStart: resourceStages.plannedStart,
      plannedEnd: resourceStages.plannedEnd,
      estimatedHours: resourceStages.estimatedHours,
      startedAt: resourceStages.startedAt,
      completedAt: resourceStages.completedAt,
      sortOrder: resourceStages.sortOrder,
    })
    .from(resourceStages)
    .innerJoin(workflowStages, eq(resourceStages.stageId, workflowStages.id))
    .where(resourceIds ? inArray(resourceStages.resourceId, resourceIds) : undefined)
    .orderBy(asc(resourceStages.resourceId), asc(resourceStages.sortOrder));
}

/** Fotografía completa de la producción (recursos + etapas). Se comparte en la misma petición. */
export const getProductionSnapshot = cache(async () => {
  const [rows, stages] = await Promise.all([listResources(), listStagesFor()]);
  return { rows, stages, today: await requestToday() };
});

export async function getResourceDetail(id: string) {
  const [row] = await listResources(EMPTY_FILTERS, { ids: [id] });
  if (!row) return null;

  const [base] = await db.select().from(resources).where(eq(resources.id, id));
  const depResource = alias(resources, "dep_resource");
  const [stages, dependsOn, blocking, commentRows, activityRows] = await Promise.all([
    listStagesFor([id]),
    db
      .select({
        id: depResource.id,
        code: depResource.code,
        title: depResource.title,
        statusId: depResource.statusId,
        dueDate: depResource.dueDate,
      })
      .from(resourceDependencies)
      .innerJoin(depResource, eq(resourceDependencies.dependsOnId, depResource.id))
      .where(eq(resourceDependencies.resourceId, id)),
    db
      .select({
        id: depResource.id,
        code: depResource.code,
        title: depResource.title,
        statusId: depResource.statusId,
        dueDate: depResource.dueDate,
      })
      .from(resourceDependencies)
      .innerJoin(depResource, eq(resourceDependencies.resourceId, depResource.id))
      .where(eq(resourceDependencies.dependsOnId, id)),
    db
      .select({
        id: comments.id,
        body: comments.body,
        createdAt: comments.createdAt,
        userId: comments.userId,
      })
      .from(comments)
      .where(eq(comments.resourceId, id))
      .orderBy(asc(comments.createdAt)),
    db
      .select()
      .from(activities)
      .where(eq(activities.resourceId, id))
      .orderBy(desc(activities.createdAt))
      .limit(200),
  ]);

  return {
    row,
    description: base?.description ?? null,
    createdAt: base?.createdAt ?? null,
    createdById: base?.createdById ?? null,
    stages,
    dependsOn,
    blocking,
    comments: commentRows,
    activity: activityRows,
  };
}

export type ResourceDetail = NonNullable<Awaited<ReturnType<typeof getResourceDetail>>>;

export async function searchResources(term: string, limit = 12) {
  const q = term.trim();
  if (!q) return [];
  const like_ = `%${q.replace(/[%_]/g, "")}%`;
  return db
    .select({
      id: resources.id,
      code: resources.code,
      title: resources.title,
      statusId: resources.statusId,
      externalCode: resources.externalCode,
    })
    .from(resources)
    .where(
      or(
        like(resources.title, like_),
        like(resources.code, like_),
        like(resources.externalCode, like_),
      ),
    )
    .orderBy(desc(resources.updatedAt))
    .limit(limit);
}

/** Lista ligera para selectores (dependencias, búsqueda). */
export async function listResourceOptions() {
  return db
    .select({ id: resources.id, code: resources.code, title: resources.title, statusId: resources.statusId })
    .from(resources)
    .orderBy(asc(resources.code));
}

export type ResourceOption = Awaited<ReturnType<typeof listResourceOptions>>[number];
