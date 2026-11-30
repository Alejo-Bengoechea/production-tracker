import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  like,
  or,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { cache } from "react";
import { db } from "@/db";
import {
  activities,
  challenges,
  comments,
  programs,
  resourceAssignments,
  resourceDependencies,
  resources,
  workflows,
  type ChallengeStatus,
} from "@/db/schema";
import { addDaysISO } from "@/lib/domain/dates";
import { computeMilestones } from "@/lib/domain/challenge-pipeline";
import type { WorkflowStage } from "@/lib/domain/workflow-definition";
import { FINAL_PRODUCTION_STATUS, INITIAL_PRODUCTION_STATUS, type ChallengeDisplayState } from "@/lib/domain/challenge-state";
import type { ResourceFilters } from "@/lib/filters";
import { requestToday } from "../request";

export interface ResourceRow {
  vacationConflicts?: string[];
  production?: Pick<typeof challenges.$inferSelect, "id" | "pmId" | "diId" | "diUserId" | "dgId" | "dgUserId" | "qaId" | "qaUserId" |
    "overrides" | "completedAt" | "program" | "project" | "releaseWeek" | "distributed" | "sortOrder">;
  productionStatus: ChallengeStatus;
  id: string;
  code: string;
  title: string;
  externalCode: string | null;
  typeId: string;
  additionalTypeIds: string[];
  programId: string;
  projectId: string | null;
  journeyOrder: number | null;
  clientId: string;
  workflowId: string;
  workflowName: string;
  workflowStages: WorkflowStage[];
  state: ChallengeDisplayState;
  priority: (typeof resources.$inferSelect)["priority"];
  languages: string[];
  durationMinutes: number | null;
  estimatedHours: number;
  version: string;
  tags: string[];
  linkBasecamp: string | null;
  linkKanbanize: string | null;
  linkSharepoint: string | null;
  requestedAt: string | null;
  startDate: string | null;
  dueDate: string | null;
  deliveredAt: string | null;
  updatedAt: Date;
  /** roleId → userId */
  assignments: Record<string, string>;
  /** Dependencias aún no entregadas. */
  blockedBy: number;
}

const productionStatus = sql<ChallengeStatus>`coalesce(${challenges.status}, ${INITIAL_PRODUCTION_STATUS})`;
function displayState(manualState: SQLWrapper) {
  return sql<ChallengeDisplayState>`case when ${productionStatus} = ${FINAL_PRODUCTION_STATUS} then ${manualState} else 'in_production' end`;
}
const challengeState = displayState(resources.state);

function buildConditions(f: ResourceFilters): SQL[] {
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
  if (f.states.length) conditions.push(inArray(challengeState, f.states));
  if (f.productionStatuses.length) conditions.push(inArray(productionStatus, f.productionStatuses));
  if (f.workflows.length) conditions.push(inArray(resources.workflowId, f.workflows));
  if (f.types.length) {
    conditions.push(sql`(${inArray(resources.typeId, f.types)} OR EXISTS (
      SELECT 1 FROM json_each(${resources.additionalTypeIds}) WHERE ${inArray(sql`value`, f.types)}
    ))`);
  }
  if (f.priorities.length) conditions.push(inArray(resources.priority, f.priorities));
  if (f.assignees.length) {
    conditions.push(
      or(inArray(
        resources.id,
        db
          .select({ id: resourceAssignments.resourceId })
          .from(resourceAssignments)
          .where(inArray(resourceAssignments.userId, f.assignees)),
      ), ...[challenges.pmId, challenges.diUserId, challenges.dgUserId, challenges.qaUserId, challenges.diId, challenges.dgId, challenges.qaId]
        .map((column) => inArray(column, f.assignees)))!,
    );
  }
  if (f.hideClosed) conditions.push(sql`${challengeState} <> 'archived'`);
  return conditions;
}

function matchesDeadline(row: Pick<ResourceRow, "state" | "dueDate">, filters: ResourceFilters, today: string, rangeEnd: string) {
  const date = row.dueDate;
  if (filters.from && (!date || date < filters.from)) return false;
  if (filters.to && (!date || date > filters.to)) return false;
  switch (filters.due) {
    case "vencidos": return !!date && date < today && row.state !== "archived";
    case "hoy": return date === today;
    case "semana":
    case "mes": return !!date && date >= today && date <= rangeEnd;
    case "sin-fecha": return !date;
    default: return true;
  }
}

export const EMPTY_FILTERS: ResourceFilters = {
  clients: [],
  programs: [],
  projects: [],
  states: [],
  productionStatuses: [],
  workflows: [],
  assignees: [],
  types: [],
  priorities: [],
  hideClosed: false,
};

export async function listResources(
  filters: ResourceFilters = EMPTY_FILTERS,
  options: { ids?: string[]; limit?: number; inTracker?: boolean } = {},
): Promise<ResourceRow[]> {
  const today = await requestToday();
  const conditions = buildConditions(filters);
  if (options.ids) conditions.push(inArray(resources.id, options.ids));
  if (options.inTracker) conditions.push(eq(challenges.inTracker, true));

  const records = await db
    .select({
      id: resources.id,
      code: resources.code,
      title: resources.title,
      externalCode: resources.externalCode,
      typeId: resources.typeId,
      additionalTypeIds: resources.additionalTypeIds,
      programId: resources.programId,
      projectId: resources.projectId,
      journeyOrder: resources.journeyOrder,
      clientId: programs.clientId,
      workflowId: resources.workflowId,
      workflowName: workflows.name,
      workflowStages: workflows.stages,
      state: challengeState,
      productionStatus,
      production: { id: challenges.id, pmId: challenges.pmId, diId: challenges.diId, diUserId: challenges.diUserId,
        dgId: challenges.dgId, dgUserId: challenges.dgUserId, qaId: challenges.qaId, qaUserId: challenges.qaUserId,
        overrides: challenges.overrides, completedAt: challenges.completedAt, program: challenges.program, project: challenges.project,
        releaseWeek: challenges.releaseWeek, distributed: challenges.distributed, sortOrder: challenges.sortOrder },
      priority: resources.priority,
      languages: resources.languages,
      durationMinutes: resources.durationMinutes,
      estimatedHours: resources.estimatedHours,
      version: resources.version,
      tags: resources.tags,
      linkBasecamp: resources.linkBasecamp,
      linkKanbanize: resources.linkKanbanize,
      linkSharepoint: resources.linkSharepoint,
      requestedAt: resources.requestedAt,
      startDate: resources.startDate,
      dueDate: resources.dueDate,
      deliveredAt: resources.deliveredAt,
      updatedAt: resources.updatedAt,
    })
    .from(resources)
    .innerJoin(programs, eq(resources.programId, programs.id))
    .innerJoin(workflows, eq(workflows.id, resources.workflowId))
    .leftJoin(challenges, eq(challenges.resourceId, resources.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(resources.code));

  const rangeEnd = addDaysISO(today, filters.due === "mes" ? 30 : 7);
  const matched = records.map((row) => ({
    ...row,
    dueDate: row.dueDate ?? row.production?.completedAt ?? computeMilestones(
      row.workflowStages.flatMap(({ steps }) => steps), row.startDate, row.production?.overrides,
    ).at(-1)?.date ?? null,
  })).filter((row) => matchesDeadline(row, filters, today, rangeEnd))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const rows = options.limit === undefined ? matched : matched.slice(0, options.limit);

  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);

  const depResource = alias(resources, "dep_resource");
  const [assignmentRows, depRows] = await Promise.all([
    db.select().from(resourceAssignments).where(inArray(resourceAssignments.resourceId, ids)),
    db
      .select({ resourceId: resourceDependencies.resourceId, deliveredAt: depResource.deliveredAt })
      .from(resourceDependencies)
      .innerJoin(depResource, eq(resourceDependencies.dependsOnId, depResource.id))
      .where(inArray(resourceDependencies.resourceId, ids)),
  ]);

  const assignments = new Map<string, Record<string, string>>();
  for (const a of assignmentRows) {
    const current = assignments.get(a.resourceId) ?? {};
    current[a.roleId] = a.userId;
    assignments.set(a.resourceId, current);
  }
  const blocked = new Map<string, number>();
  for (const d of depRows) {
    if (!d.deliveredAt) blocked.set(d.resourceId, (blocked.get(d.resourceId) ?? 0) + 1);
  }

  return rows.map((r) => ({
    ...r,
    production: r.production ?? undefined,
    assignments: assignments.get(r.id) ?? {},
    blockedBy: blocked.get(r.id) ?? 0,
  }));
}

/** Fotografía completa de la producción (recursos). Se comparte en la misma petición. */
export const getProductionSnapshot = cache(async () => {
  const rows = await listResources();
  return { rows, today: await requestToday() };
});

export async function getResourceDetail(id: string) {
  const [row] = await listResources(EMPTY_FILTERS, { ids: [id] });
  if (!row) return null;

  const [base] = await db.select().from(resources).where(eq(resources.id, id));
  const depResource = alias(resources, "dep_resource");
  const [dependsOn, blocking, commentRows, activityRows] = await Promise.all([
    db
      .select({
        id: depResource.id,
        code: depResource.code,
        title: depResource.title,
        state: displayState(depResource.state),
        dueDate: depResource.dueDate,
      })
      .from(resourceDependencies)
      .innerJoin(depResource, eq(resourceDependencies.dependsOnId, depResource.id))
      .leftJoin(challenges, eq(challenges.resourceId, depResource.id))
      .where(eq(resourceDependencies.resourceId, id)),
    db
      .select({
        id: depResource.id,
        code: depResource.code,
        title: depResource.title,
        state: displayState(depResource.state),
        dueDate: depResource.dueDate,
      })
      .from(resourceDependencies)
      .innerJoin(depResource, eq(resourceDependencies.resourceId, depResource.id))
      .leftJoin(challenges, eq(challenges.resourceId, depResource.id))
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
      state: challengeState,
      externalCode: resources.externalCode,
    })
    .from(resources)
    .leftJoin(challenges, eq(challenges.resourceId, resources.id))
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
    .select({ id: resources.id, code: resources.code, title: resources.title, state: challengeState })
    .from(resources)
    .leftJoin(challenges, eq(challenges.resourceId, resources.id))
    .orderBy(asc(resources.code));
}

export type ResourceOption = Awaited<ReturnType<typeof listResourceOptions>>[number];

