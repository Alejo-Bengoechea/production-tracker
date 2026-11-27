import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { Executor } from "@/db";
import {
  activities,
  clients,
  comments,
  programs,
  projects,
  resourceAssignments,
  resourceDependencies,
  resources,
  resourceStages,
  resourceTypes,
  roles,
  statuses,
  users,
  workflows,
  workflowStages,
  type Priority,
  type Resource,
  type Status,
  type StatusCategory,
} from "@/db/schema";
import { PRIORITY_META } from "@/lib/constants";
import { renderCode } from "@/lib/domain/coding";
import { todayISO } from "@/lib/domain/dates";
import { scheduleStages, splitHours } from "@/lib/domain/scheduling";
import { logActivity, type ActivityEntry } from "./activity";
import { DomainError, newId } from "./core";
import { getSettings } from "./settings";

// ─── Utilidades ──────────────────────────────────────────────────────────────

async function getResourceOrThrow(ex: Executor, id: string): Promise<Resource> {
  const [row] = await ex.select().from(resources).where(eq(resources.id, id));
  if (!row) throw new DomainError("El recurso no existe o ha sido eliminado.");
  return row;
}

async function getStatus(ex: Executor, id: string): Promise<Status> {
  const [row] = await ex.select().from(statuses).where(eq(statuses.id, id));
  if (!row) throw new DomainError("Estado no válido.");
  return row;
}

async function firstStatusOf(ex: Executor, category: StatusCategory): Promise<Status | undefined> {
  const [row] = await ex
    .select()
    .from(statuses)
    .where(eq(statuses.category, category))
    .orderBy(asc(statuses.sortOrder))
    .limit(1);
  return row;
}

async function defaultStatus(ex: Executor): Promise<Status> {
  const [row] = await ex
    .select()
    .from(statuses)
    .orderBy(sql`${statuses.isDefault} desc`, asc(statuses.sortOrder))
    .limit(1);
  if (!row) throw new DomainError("No hay estados configurados.");
  return row;
}

async function userName(ex: Executor, id: string | null | undefined) {
  if (!id) return null;
  const [u] = await ex.select({ name: users.name }).from(users).where(eq(users.id, id));
  return u?.name ?? null;
}

async function nameOf(
  ex: Executor,
  table: typeof programs | typeof projects | typeof resourceTypes | typeof statuses | typeof workflows,
  id: string | null | undefined,
) {
  if (!id) return null;
  const [row] = await ex.select({ name: table.name }).from(table).where(eq(table.id, id));
  return row?.name ?? null;
}

const touch = () => ({ updatedAt: new Date() });

// ─── Codificación ────────────────────────────────────────────────────────────

export async function generateResourceCode(
  ex: Executor,
  input: { programId: string; projectId?: string | null; typeId: string },
  templateOverride?: string,
): Promise<{ code: string; seq: number }> {
  const [program] = await ex
    .select({ code: programs.code, clientCode: clients.code })
    .from(programs)
    .innerJoin(clients, eq(programs.clientId, clients.id))
    .where(eq(programs.id, input.programId));
  if (!program) throw new DomainError("El programa no existe.");

  const [type] = await ex
    .select({ code: resourceTypes.code })
    .from(resourceTypes)
    .where(eq(resourceTypes.id, input.typeId));
  if (!type) throw new DomainError("El tipo de recurso no existe.");

  let projectCode: string | null = null;
  if (input.projectId) {
    const [project] = await ex
      .select({ code: projects.code })
      .from(projects)
      .where(eq(projects.id, input.projectId));
    projectCode = project?.code ?? null;
  }

  const [{ maxSeq }] = await ex
    .select({ maxSeq: sql<number>`coalesce(max(${resources.seq}), 0)` })
    .from(resources)
    .where(eq(resources.programId, input.programId));

  let template = templateOverride ?? (await getSettings(ex)).codeTemplate;
  if (!template.includes("{SEQ}")) template = `${template}-{SEQ}`;

  let seq = Number(maxSeq) + 1;
  for (let attempt = 0; attempt < 200; attempt++, seq++) {
    const code = renderCode(template, {
      client: program.clientCode,
      program: program.code,
      project: projectCode,
      type: type.code,
      year: new Date().getFullYear(),
      seq,
    });
    const [exists] = await ex
      .select({ id: resources.id })
      .from(resources)
      .where(eq(resources.code, code))
      .limit(1);
    if (!exists) return { code, seq };
  }
  throw new DomainError("No se pudo generar un código único.");
}

// ─── Etapas ──────────────────────────────────────────────────────────────────

interface InstantiateOptions {
  resourceId: string;
  workflowId: string;
  startDate: string;
  estimatedHours: number;
  assignments: Record<string, string | null | undefined>;
  activateFirst: boolean;
}

export async function instantiateStages(ex: Executor, opts: InstantiateOptions) {
  const stages = await ex
    .select()
    .from(workflowStages)
    .where(eq(workflowStages.workflowId, opts.workflowId))
    .orderBy(asc(workflowStages.sortOrder));

  await ex.delete(resourceStages).where(eq(resourceStages.resourceId, opts.resourceId));

  if (!stages.length) {
    await ex.update(resources).set({ currentStageId: null }).where(eq(resources.id, opts.resourceId));
    return;
  }

  const plan = scheduleStages(opts.startDate, stages);
  const hours = splitHours(opts.estimatedHours, stages);
  const now = new Date();

  await ex.insert(resourceStages).values(
    stages.map((stage, i) => ({
      id: newId(),
      resourceId: opts.resourceId,
      stageId: stage.id,
      sortOrder: i,
      state: opts.activateFirst && i === 0 ? ("in_progress" as const) : ("pending" as const),
      assigneeId: stage.roleId ? (opts.assignments[stage.roleId] ?? null) : null,
      plannedStart: plan[i].plannedStart,
      plannedEnd: plan[i].plannedEnd,
      estimatedHours: hours[i],
      startedAt: opts.activateFirst && i === 0 ? now : null,
    })),
  );

  await ex
    .update(resources)
    .set({ currentStageId: stages[0].id })
    .where(eq(resources.id, opts.resourceId));
}

async function loadStages(ex: Executor, resourceId: string) {
  return ex
    .select({
      id: resourceStages.id,
      stageId: resourceStages.stageId,
      sortOrder: resourceStages.sortOrder,
      state: resourceStages.state,
      plannedStart: resourceStages.plannedStart,
      plannedEnd: resourceStages.plannedEnd,
      startedAt: resourceStages.startedAt,
      completedAt: resourceStages.completedAt,
      name: workflowStages.name,
      durationDays: workflowStages.durationDays,
    })
    .from(resourceStages)
    .innerJoin(workflowStages, eq(resourceStages.stageId, workflowStages.id))
    .where(eq(resourceStages.resourceId, resourceId))
    .orderBy(asc(resourceStages.sortOrder));
}

/** Replanifica las etapas no completadas en secuencia a partir de `fromDate`. */
export async function replanStages(
  ex: Executor,
  resourceId: string,
  fromDate: string,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, resourceId);
  const stages = await loadStages(ex, resourceId);
  const open = stages.filter((s) => s.state === "pending" || s.state === "in_progress");
  if (!open.length) return;
  const plan = scheduleStages(
    fromDate,
    open.map((s) => ({ id: s.id, durationDays: s.durationDays })),
  );
  for (const p of plan) {
    await ex
      .update(resourceStages)
      .set({ plannedStart: p.plannedStart, plannedEnd: p.plannedEnd })
      .where(eq(resourceStages.id, p.stageId));
  }
  await ex.update(resources).set(touch()).where(eq(resources.id, resourceId));
  await logActivity(ex, {
    resourceId,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "replanned",
    toValue: `${plan[0].plannedStart} → ${plan[plan.length - 1].plannedEnd}`,
  });
}

/** Si el recurso está en backlog/por iniciar y empieza el trabajo, pasa al primer estado "en curso". */
async function ensureStartedStatus(
  ex: Executor,
  resource: Resource,
  actorId: string | null,
  log: ActivityEntry[],
) {
  const status = await getStatus(ex, resource.statusId);
  if (status.category !== "backlog" && status.category !== "unstarted") return;
  const started = await firstStatusOf(ex, "started");
  if (!started) return;
  await ex.update(resources).set({ statusId: started.id }).where(eq(resources.id, resource.id));
  log.push({
    resourceId: resource.id,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "updated",
    field: "status",
    fromValue: status.name,
    toValue: started.name,
  });
}

async function markDelivered(
  ex: Executor,
  resource: Resource,
  actorId: string | null,
  log: ActivityEntry[],
) {
  const fromStatus = await getStatus(ex, resource.statusId);
  if (fromStatus.category === "completed") return;
  const completed = await firstStatusOf(ex, "completed");
  if (!completed) return;
  await ex
    .update(resources)
    .set({ statusId: completed.id, deliveredAt: resource.deliveredAt ?? todayISO() })
    .where(eq(resources.id, resource.id));
  log.push({
    resourceId: resource.id,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "updated",
    field: "status",
    fromValue: fromStatus.name,
    toValue: completed.name,
  });
}

export type StageCommand = "start" | "complete" | "reopen" | "skip";

/** Ejecuta una transición sobre una tarea de etapa y aplica la automatización del flujo. */
export async function transitionStage(
  ex: Executor,
  resourceStageId: string,
  command: StageCommand,
  actorId: string | null,
) {
  const [rs] = await ex
    .select({
      id: resourceStages.id,
      resourceId: resourceStages.resourceId,
      stageId: resourceStages.stageId,
      sortOrder: resourceStages.sortOrder,
      state: resourceStages.state,
      name: workflowStages.name,
    })
    .from(resourceStages)
    .innerJoin(workflowStages, eq(resourceStages.stageId, workflowStages.id))
    .where(eq(resourceStages.id, resourceStageId));
  if (!rs) throw new DomainError("La etapa no existe.");

  const resource = await getResourceOrThrow(ex, rs.resourceId);
  const now = new Date();
  const log: ActivityEntry[] = [];
  const base = {
    resourceId: resource.id,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
  };

  if (command === "start") {
    await ex
      .update(resourceStages)
      .set({ state: "in_progress", startedAt: now, completedAt: null })
      .where(eq(resourceStages.id, rs.id));
    await ex.update(resources).set({ currentStageId: rs.stageId, ...touch() }).where(eq(resources.id, resource.id));
    log.push({ ...base, action: "stage_started", toValue: rs.name });
    await ensureStartedStatus(ex, resource, actorId, log);
  }

  if (command === "complete" || command === "skip") {
    await ex
      .update(resourceStages)
      .set(
        command === "complete"
          ? { state: "done", completedAt: now }
          : { state: "skipped", completedAt: null },
      )
      .where(eq(resourceStages.id, rs.id));
    log.push({ ...base, action: command === "complete" ? "stage_completed" : "stage_skipped", toValue: rs.name });

    const all = await loadStages(ex, resource.id);
    const stillInProgress = all.find((s) => s.state === "in_progress");
    const next = all.find((s) => s.sortOrder > rs.sortOrder && s.state === "pending");

    if (stillInProgress) {
      await ex
        .update(resources)
        .set({ currentStageId: stillInProgress.stageId, ...touch() })
        .where(eq(resources.id, resource.id));
    } else if (next) {
      await ex
        .update(resourceStages)
        .set({ state: "in_progress", startedAt: now })
        .where(eq(resourceStages.id, next.id));
      await ex.update(resources).set({ currentStageId: next.stageId, ...touch() }).where(eq(resources.id, resource.id));
      log.push({ ...base, action: "stage_started", toValue: next.name });
      await ensureStartedStatus(ex, resource, actorId, log);
    } else if (all.every((s) => s.state === "done" || s.state === "skipped")) {
      await ex.update(resources).set(touch()).where(eq(resources.id, resource.id));
      await markDelivered(ex, resource, actorId, log);
    }
  }

  if (command === "reopen") {
    await ex
      .update(resourceStages)
      .set({ state: "in_progress", completedAt: null, startedAt: now })
      .where(eq(resourceStages.id, rs.id));
    await ex.update(resources).set({ currentStageId: rs.stageId, ...touch() }).where(eq(resources.id, resource.id));
    log.push({ ...base, action: "stage_reopened", toValue: rs.name });
    const status = await getStatus(ex, resource.statusId);
    if (status.category === "completed") {
      const started = await firstStatusOf(ex, "started");
      if (started) {
        await ex
          .update(resources)
          .set({ statusId: started.id, deliveredAt: null })
          .where(eq(resources.id, resource.id));
        log.push({ ...base, action: "updated", field: "status", fromValue: status.name, toValue: started.name });
      }
    }
  }

  await logActivity(ex, log);
}

/** Mueve el recurso a una etapa: las anteriores quedan completadas y las posteriores pendientes. */
export async function moveToStage(
  ex: Executor,
  resourceId: string,
  stageId: string,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, resourceId);
  const stages = await loadStages(ex, resourceId);
  const target = stages.find((s) => s.stageId === stageId);
  if (!target) throw new DomainError("La etapa no pertenece al flujo del recurso.");
  if (resource.currentStageId === stageId && target.state === "in_progress") return;

  const now = new Date();
  for (const s of stages) {
    if (s.sortOrder < target.sortOrder && s.state !== "done" && s.state !== "skipped") {
      await ex.update(resourceStages).set({ state: "done", completedAt: now }).where(eq(resourceStages.id, s.id));
    } else if (s.sortOrder === target.sortOrder) {
      await ex
        .update(resourceStages)
        .set({ state: "in_progress", startedAt: s.startedAt ?? now, completedAt: null })
        .where(eq(resourceStages.id, s.id));
    } else if (s.sortOrder > target.sortOrder && s.state !== "skipped") {
      await ex
        .update(resourceStages)
        .set({ state: "pending", completedAt: null, startedAt: null })
        .where(eq(resourceStages.id, s.id));
    }
  }
  await ex.update(resources).set({ currentStageId: stageId, ...touch() }).where(eq(resources.id, resourceId));

  const from = stages.find((s) => s.stageId === resource.currentStageId)?.name ?? null;
  const log: ActivityEntry[] = [
    {
      resourceId,
      entityType: "resource",
      entityLabel: resource.code,
      userId: actorId,
      action: "updated",
      field: "stage",
      fromValue: from,
      toValue: target.name,
    },
  ];
  const status = await getStatus(ex, resource.statusId);
  if (status.category === "completed") {
    const started = await firstStatusOf(ex, "started");
    if (started) {
      await ex
        .update(resources)
        .set({ statusId: started.id, deliveredAt: null })
        .where(eq(resources.id, resourceId));
      log.push({ ...log[0], field: "status", fromValue: status.name, toValue: started.name });
    }
  } else {
    await ensureStartedStatus(ex, resource, actorId, log);
  }
  await logActivity(ex, log);
}

// ─── Creación ────────────────────────────────────────────────────────────────

export interface CreateResourceInput {
  title: string;
  description?: string | null;
  typeId: string;
  programId: string;
  projectId?: string | null;
  workflowId?: string | null;
  statusId?: string | null;
  priority?: Priority;
  language?: string;
  durationMinutes?: number | null;
  estimatedHours?: number | null;
  requestedAt?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  externalCode?: string | null;
  version?: string;
  tags?: string[];
  assignments?: Record<string, string | null | undefined>;
}

export async function createResource(
  ex: Executor,
  input: CreateResourceInput,
  actorId: string | null,
  options: { createdAt?: Date; logAction?: string } = {},
) {
  const [type] = await ex.select().from(resourceTypes).where(eq(resourceTypes.id, input.typeId));
  if (!type) throw new DomainError("Selecciona un tipo de recurso válido.");

  let workflowId = input.workflowId ?? type.defaultWorkflowId ?? null;
  if (!workflowId) {
    const [wf] = await ex
      .select({ id: workflows.id })
      .from(workflows)
      .orderBy(sql`${workflows.isDefault} desc`, asc(workflows.createdAt))
      .limit(1);
    workflowId = wf?.id ?? null;
  }
  if (!workflowId) throw new DomainError("No hay flujos de producción configurados.");

  if (input.projectId) {
    const [project] = await ex.select().from(projects).where(eq(projects.id, input.projectId));
    if (!project || project.programId !== input.programId) {
      throw new DomainError("El proyecto no pertenece al programa seleccionado.");
    }
  }

  const status = input.statusId ? await getStatus(ex, input.statusId) : await defaultStatus(ex);
  const id = newId();
  const { code, seq } = await generateResourceCode(ex, input);
  const estimatedHours = input.estimatedHours ?? type.defaultHours;
  const createdAt = options.createdAt ?? new Date();

  await ex.insert(resources).values({
    id,
    code,
    seq,
    externalCode: input.externalCode || null,
    title: input.title.trim(),
    description: input.description || null,
    typeId: type.id,
    programId: input.programId,
    projectId: input.projectId || null,
    workflowId,
    statusId: status.id,
    priority: input.priority ?? "medium",
    language: input.language ?? "es",
    durationMinutes: input.durationMinutes ?? null,
    estimatedHours,
    version: input.version ?? "1.0",
    tags: input.tags ?? [],
    requestedAt: input.requestedAt || todayISO(),
    startDate: input.startDate || null,
    dueDate: input.dueDate || null,
    deliveredAt: status.category === "completed" ? todayISO() : null,
    createdById: actorId,
    createdAt,
    updatedAt: createdAt,
  });

  const assignments = Object.fromEntries(
    Object.entries(input.assignments ?? {}).filter(([, userId]) => !!userId),
  ) as Record<string, string>;
  if (Object.keys(assignments).length) {
    await ex
      .insert(resourceAssignments)
      .values(Object.entries(assignments).map(([roleId, userId]) => ({ resourceId: id, roleId, userId })));
  }

  await instantiateStages(ex, {
    resourceId: id,
    workflowId,
    startDate: input.startDate || input.requestedAt || todayISO(),
    estimatedHours,
    assignments,
    activateFirst: status.category === "started" || status.category === "review",
  });

  await logActivity(ex, {
    resourceId: id,
    entityType: "resource",
    entityLabel: code,
    userId: actorId,
    action: options.logAction ?? "created",
    toValue: input.title.trim(),
    createdAt,
  });

  return { id, code };
}

export async function duplicateResource(ex: Executor, id: string, actorId: string | null) {
  const source = await getResourceOrThrow(ex, id);
  const assignmentRows = await ex
    .select()
    .from(resourceAssignments)
    .where(eq(resourceAssignments.resourceId, id));
  const status = await defaultStatus(ex);
  return createResource(
    ex,
    {
      title: `${source.title} (copia)`,
      description: source.description,
      typeId: source.typeId,
      programId: source.programId,
      projectId: source.projectId,
      workflowId: source.workflowId,
      statusId: status.id,
      priority: source.priority,
      language: source.language,
      durationMinutes: source.durationMinutes,
      estimatedHours: source.estimatedHours,
      startDate: source.startDate,
      dueDate: source.dueDate,
      tags: source.tags,
      version: source.version,
      assignments: Object.fromEntries(assignmentRows.map((a) => [a.roleId, a.userId])),
    },
    actorId,
    { logAction: "duplicated" },
  );
}

// ─── Actualización ───────────────────────────────────────────────────────────

export interface ResourcePatch {
  title?: string;
  description?: string | null;
  typeId?: string;
  programId?: string;
  projectId?: string | null;
  statusId?: string;
  priority?: Priority;
  language?: string;
  durationMinutes?: number | null;
  estimatedHours?: number;
  requestedAt?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  deliveredAt?: string | null;
  externalCode?: string | null;
  version?: string;
  tags?: string[];
  code?: string;
}

const SIMPLE_FIELDS: Record<string, string> = {
  title: "title",
  description: "description",
  language: "language",
  durationMinutes: "duration",
  estimatedHours: "hours",
  requestedAt: "requestedAt",
  startDate: "startDate",
  dueDate: "dueDate",
  deliveredAt: "deliveredAt",
  externalCode: "externalCode",
  version: "version",
};

const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export async function updateResource(
  ex: Executor,
  id: string,
  patch: ResourcePatch,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, id);
  const log: ActivityEntry[] = [];
  const base = { resourceId: id, entityType: "resource", entityLabel: resource.code, userId: actorId };
  const changes: Partial<typeof resources.$inferInsert> = {};

  for (const [key, field] of Object.entries(SIMPLE_FIELDS)) {
    if (!(key in patch)) continue;
    const next = patch[key as keyof ResourcePatch];
    const prev = resource[key as keyof Resource];
    if (str(next) === str(prev)) continue;
    (changes as Record<string, unknown>)[key] = next === "" ? null : next;
    log.push({
      ...base,
      action: "updated",
      field,
      fromValue: field === "description" ? null : str(prev),
      toValue: field === "description" ? null : str(next),
    });
  }

  if (patch.title !== undefined && !patch.title.trim()) {
    throw new DomainError("El título no puede estar vacío.");
  }

  if (patch.code !== undefined && patch.code !== resource.code) {
    const code = patch.code.trim().toUpperCase();
    if (!code) throw new DomainError("El código no puede estar vacío.");
    const [exists] = await ex
      .select({ id: resources.id })
      .from(resources)
      .where(and(eq(resources.code, code), ne(resources.id, id)));
    if (exists) throw new DomainError(`El código ${code} ya está en uso.`);
    changes.code = code;
    log.push({ ...base, action: "updated", field: "code", fromValue: resource.code, toValue: code });
  }

  if (patch.tags !== undefined) {
    const next = [...new Set(patch.tags.map((t) => t.trim()).filter(Boolean))];
    if (JSON.stringify(next) !== JSON.stringify(resource.tags)) {
      changes.tags = next;
      log.push({
        ...base,
        action: "updated",
        field: "tags",
        fromValue: resource.tags.join(", ") || null,
        toValue: next.join(", ") || null,
      });
    }
  }

  if (patch.priority && patch.priority !== resource.priority) {
    changes.priority = patch.priority;
    log.push({
      ...base,
      action: "updated",
      field: "priority",
      fromValue: PRIORITY_META[resource.priority].label,
      toValue: PRIORITY_META[patch.priority].label,
    });
  }

  if (patch.typeId && patch.typeId !== resource.typeId) {
    changes.typeId = patch.typeId;
    log.push({
      ...base,
      action: "updated",
      field: "type",
      fromValue: await nameOf(ex, resourceTypes, resource.typeId),
      toValue: await nameOf(ex, resourceTypes, patch.typeId),
    });
  }

  const programId = patch.programId ?? resource.programId;
  if (patch.programId && patch.programId !== resource.programId) {
    changes.programId = patch.programId;
    log.push({
      ...base,
      action: "updated",
      field: "program",
      fromValue: await nameOf(ex, programs, resource.programId),
      toValue: await nameOf(ex, programs, patch.programId),
    });
    if (!("projectId" in patch) && resource.projectId) changes.projectId = null;
  }

  if ("projectId" in patch && (patch.projectId ?? null) !== resource.projectId) {
    if (patch.projectId) {
      const [project] = await ex.select().from(projects).where(eq(projects.id, patch.projectId));
      if (!project || project.programId !== programId) {
        throw new DomainError("El proyecto no pertenece al programa del recurso.");
      }
    }
    changes.projectId = patch.projectId ?? null;
    log.push({
      ...base,
      action: "updated",
      field: "project",
      fromValue: await nameOf(ex, projects, resource.projectId),
      toValue: await nameOf(ex, projects, patch.projectId),
    });
  }

  if (Object.keys(changes).length) {
    await ex.update(resources).set({ ...changes, ...touch() }).where(eq(resources.id, id));
  }

  // Re-reparto de horas entre etapas.
  if (changes.estimatedHours !== undefined) {
    const stages = await loadStages(ex, id);
    const hours = splitHours(
      Number(changes.estimatedHours) || 0,
      stages.map((s) => ({ id: s.id, durationDays: s.durationDays })),
    );
    for (let i = 0; i < stages.length; i++) {
      await ex
        .update(resourceStages)
        .set({ estimatedHours: hours[i] })
        .where(eq(resourceStages.id, stages[i].id));
    }
  }

  // Si cambia la fecha de inicio y aún no ha empezado ninguna etapa, replanificamos.
  if (changes.startDate) {
    const stages = await loadStages(ex, id);
    if (stages.every((s) => s.state === "pending")) {
      const plan = scheduleStages(
        changes.startDate,
        stages.map((s) => ({ id: s.id, durationDays: s.durationDays })),
      );
      for (const p of plan) {
        await ex
          .update(resourceStages)
          .set({ plannedStart: p.plannedStart, plannedEnd: p.plannedEnd })
          .where(eq(resourceStages.id, p.stageId));
      }
    }
  }

  await logActivity(ex, log);

  if (patch.statusId && patch.statusId !== resource.statusId) {
    await changeStatus(ex, id, patch.statusId, actorId);
  }
}

export async function changeStatus(
  ex: Executor,
  id: string,
  statusId: string,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, id);
  if (resource.statusId === statusId) return;
  const from = await getStatus(ex, resource.statusId);
  const to = await getStatus(ex, statusId);
  const now = new Date();
  const base = { resourceId: id, entityType: "resource", entityLabel: resource.code, userId: actorId };

  const changes: Partial<typeof resources.$inferInsert> = { statusId, updatedAt: now };
  if (to.category === "completed") {
    changes.deliveredAt = resource.deliveredAt ?? todayISO();
    await ex
      .update(resourceStages)
      .set({ state: "done", completedAt: now })
      .where(
        and(
          eq(resourceStages.resourceId, id),
          inArray(resourceStages.state, ["pending", "in_progress"]),
        ),
      );
  } else if (from.category === "completed") {
    changes.deliveredAt = null;
  }

  if (to.category === "started" || to.category === "review") {
    const stages = await loadStages(ex, id);
    if (!stages.some((s) => s.state === "in_progress")) {
      const next = stages.find((s) => s.state === "pending") ?? stages[stages.length - 1];
      if (next) {
        await ex
          .update(resourceStages)
          .set({ state: "in_progress", startedAt: now, completedAt: null })
          .where(eq(resourceStages.id, next.id));
        changes.currentStageId = next.stageId;
      }
    }
  }

  await ex.update(resources).set(changes).where(eq(resources.id, id));
  await logActivity(ex, { ...base, action: "updated", field: "status", fromValue: from.name, toValue: to.name });
}

export async function changeWorkflow(
  ex: Executor,
  id: string,
  workflowId: string,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, id);
  if (resource.workflowId === workflowId) return;
  const assignmentRows = await ex
    .select()
    .from(resourceAssignments)
    .where(eq(resourceAssignments.resourceId, id));
  const status = await getStatus(ex, resource.statusId);
  await ex.update(resources).set({ workflowId, ...touch() }).where(eq(resources.id, id));
  await instantiateStages(ex, {
    resourceId: id,
    workflowId,
    startDate: resource.startDate ?? todayISO(),
    estimatedHours: resource.estimatedHours,
    assignments: Object.fromEntries(assignmentRows.map((a) => [a.roleId, a.userId])),
    activateFirst: status.category === "started" || status.category === "review",
  });
  await logActivity(ex, {
    resourceId: id,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "updated",
    field: "workflow",
    fromValue: await nameOf(ex, workflows, resource.workflowId),
    toValue: await nameOf(ex, workflows, workflowId),
  });
}

export async function setAssignment(
  ex: Executor,
  resourceId: string,
  roleId: string,
  userId: string | null,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, resourceId);
  const [current] = await ex
    .select()
    .from(resourceAssignments)
    .where(and(eq(resourceAssignments.resourceId, resourceId), eq(resourceAssignments.roleId, roleId)));
  if ((current?.userId ?? null) === userId) return;

  if (userId) {
    await ex
      .insert(resourceAssignments)
      .values({ resourceId, roleId, userId })
      .onConflictDoUpdate({
        target: [resourceAssignments.resourceId, resourceAssignments.roleId],
        set: { userId },
      });
  } else {
    await ex
      .delete(resourceAssignments)
      .where(and(eq(resourceAssignments.resourceId, resourceId), eq(resourceAssignments.roleId, roleId)));
  }

  // Las tareas abiertas de ese rol pasan al nuevo responsable.
  const roleStageIds = ex
    .select({ id: workflowStages.id })
    .from(workflowStages)
    .where(eq(workflowStages.roleId, roleId));
  await ex
    .update(resourceStages)
    .set({ assigneeId: userId })
    .where(
      and(
        eq(resourceStages.resourceId, resourceId),
        inArray(resourceStages.stageId, roleStageIds),
        inArray(resourceStages.state, ["pending", "in_progress"]),
      ),
    );

  await ex.update(resources).set(touch()).where(eq(resources.id, resourceId));
  const [role] = await ex.select({ key: roles.key }).from(roles).where(eq(roles.id, roleId));
  await logActivity(ex, {
    resourceId,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "assigned",
    field: role ? `assignee:${role.key}` : "assignee",
    fromValue: await userName(ex, current?.userId),
    toValue: await userName(ex, userId),
  });
}

export async function updateStage(
  ex: Executor,
  resourceStageId: string,
  patch: {
    assigneeId?: string | null;
    plannedStart?: string | null;
    plannedEnd?: string | null;
    estimatedHours?: number;
  },
  actorId: string | null,
) {
  const [rs] = await ex
    .select({ stage: resourceStages, name: workflowStages.name })
    .from(resourceStages)
    .innerJoin(workflowStages, eq(resourceStages.stageId, workflowStages.id))
    .where(eq(resourceStages.id, resourceStageId));
  if (!rs) throw new DomainError("La etapa no existe.");
  const resource = await getResourceOrThrow(ex, rs.stage.resourceId);
  if (patch.plannedStart && patch.plannedEnd && patch.plannedEnd < patch.plannedStart) {
    throw new DomainError("La fecha de fin no puede ser anterior a la de inicio.");
  }
  await ex.update(resourceStages).set(patch).where(eq(resourceStages.id, resourceStageId));
  await ex.update(resources).set(touch()).where(eq(resources.id, resource.id));

  const log: ActivityEntry[] = [];
  const base = { resourceId: resource.id, entityType: "resource", entityLabel: resource.code, userId: actorId };
  if ("assigneeId" in patch && patch.assigneeId !== rs.stage.assigneeId) {
    log.push({
      ...base,
      action: "assigned",
      field: `stage:${rs.name}`,
      fromValue: await userName(ex, rs.stage.assigneeId),
      toValue: await userName(ex, patch.assigneeId),
    });
  }
  if (
    (patch.plannedStart !== undefined && patch.plannedStart !== rs.stage.plannedStart) ||
    (patch.plannedEnd !== undefined && patch.plannedEnd !== rs.stage.plannedEnd)
  ) {
    log.push({
      ...base,
      action: "updated",
      field: `stage:${rs.name}`,
      fromValue: `${rs.stage.plannedStart ?? "—"} → ${rs.stage.plannedEnd ?? "—"}`,
      toValue: `${patch.plannedStart ?? rs.stage.plannedStart ?? "—"} → ${patch.plannedEnd ?? rs.stage.plannedEnd ?? "—"}`,
    });
  }
  await logActivity(ex, log);
}

// ─── Dependencias ────────────────────────────────────────────────────────────

export async function addDependency(
  ex: Executor,
  resourceId: string,
  dependsOnId: string,
  actorId: string | null,
) {
  if (resourceId === dependsOnId) throw new DomainError("Un recurso no puede depender de sí mismo.");
  const resource = await getResourceOrThrow(ex, resourceId);
  const target = await getResourceOrThrow(ex, dependsOnId);

  // Evitar ciclos: ¿dependsOn depende (directa o indirectamente) de resource?
  const edges = await ex.select().from(resourceDependencies);
  const graph = new Map<string, string[]>();
  for (const e of edges) graph.set(e.resourceId, [...(graph.get(e.resourceId) ?? []), e.dependsOnId]);
  const stack = [dependsOnId];
  const seen = new Set<string>();
  while (stack.length) {
    const node = stack.pop()!;
    if (node === resourceId) throw new DomainError("Esta dependencia crearía un ciclo.");
    if (seen.has(node)) continue;
    seen.add(node);
    stack.push(...(graph.get(node) ?? []));
  }

  await ex.insert(resourceDependencies).values({ resourceId, dependsOnId }).onConflictDoNothing();
  await logActivity(ex, {
    resourceId,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "dependency_added",
    toValue: `${target.code} · ${target.title}`,
  });
}

export async function removeDependency(
  ex: Executor,
  resourceId: string,
  dependsOnId: string,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, resourceId);
  const [target] = await ex.select().from(resources).where(eq(resources.id, dependsOnId));
  await ex
    .delete(resourceDependencies)
    .where(and(eq(resourceDependencies.resourceId, resourceId), eq(resourceDependencies.dependsOnId, dependsOnId)));
  await logActivity(ex, {
    resourceId,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "dependency_removed",
    fromValue: target ? `${target.code} · ${target.title}` : dependsOnId,
  });
}

// ─── Comentarios y borrado ───────────────────────────────────────────────────

export async function addComment(ex: Executor, resourceId: string, body: string, actorId: string | null) {
  const resource = await getResourceOrThrow(ex, resourceId);
  const text = body.trim();
  if (!text) throw new DomainError("El comentario está vacío.");
  await ex.insert(comments).values({ id: newId(), resourceId, userId: actorId, body: text });
  await logActivity(ex, {
    resourceId,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "commented",
    toValue: text.length > 140 ? `${text.slice(0, 140)}…` : text,
  });
}

export async function deleteResource(ex: Executor, id: string, actorId: string | null) {
  const resource = await getResourceOrThrow(ex, id);
  await ex.delete(resourceStages).where(eq(resourceStages.resourceId, id));
  await ex.delete(resourceAssignments).where(eq(resourceAssignments.resourceId, id));
  await ex
    .delete(resourceDependencies)
    .where(or(eq(resourceDependencies.resourceId, id), eq(resourceDependencies.dependsOnId, id)));
  await ex.delete(comments).where(eq(comments.resourceId, id));
  // Conservamos el historial, desvinculado del recurso.
  await ex.update(activities).set({ resourceId: null }).where(eq(activities.resourceId, id));
  await ex.delete(resources).where(eq(resources.id, id));
  await logActivity(ex, {
    entityType: "resource",
    entityId: id,
    entityLabel: resource.code,
    userId: actorId,
    action: "deleted",
    fromValue: resource.title,
  });
}
