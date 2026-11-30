import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { Executor } from "@/db";
import {
  activities,
  CHALLENGE_PROGRAMS,
  challenges,
  clients,
  comments,
  programs,
  projects,
  resourceAssignments,
  resourceDependencies,
  resources,
  resourceTypes,
  roles,
  users,
  workflows,
  type Priority,
  type Resource,
} from "@/db/schema";
import { PRIORITY_META } from "@/lib/constants";
import { renderCode } from "@/lib/domain/coding";
import { todayISO } from "@/lib/domain/dates";
import { isTechnicalRole, TECHNICAL_ROLES } from "@/lib/domain/production-roles";
import { INITIAL_PRODUCTION_STATUS, isInProduction } from "@/lib/domain/challenge-state";
import { logActivity, type ActivityEntry } from "./activity";
import { DomainError, newId } from "./core";
import { getSettings } from "./settings";

// ─── Utilidades ──────────────────────────────────────────────────────────────

async function getResourceOrThrow(ex: Executor, id: string): Promise<Resource> {
  const [row] = await ex.select().from(resources).where(eq(resources.id, id));
  if (!row) throw new DomainError("El challenge no existe o ha sido eliminado.");
  return row;
}

async function userName(ex: Executor, id: string | null | undefined) {
  if (!id) return null;
  const [u] = await ex.select({ name: users.name }).from(users).where(eq(users.id, id));
  return u?.name ?? null;
}

async function nameOf(
  ex: Executor,
  table: typeof programs | typeof projects | typeof resourceTypes | typeof workflows,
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
  if (!type) throw new DomainError("El tipo de challenge no existe.");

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

// ─── Creación ────────────────────────────────────────────────────────────────

async function validateAdditionalTypes(ex: Executor, primary: string, ids: string[]) {
  const additional = [...new Set(ids)].filter((id) => id !== primary);
  const selected = [primary, ...additional];
  const found = await ex.select({ id: resourceTypes.id }).from(resourceTypes).where(inArray(resourceTypes.id, selected));
  if (found.length !== selected.length) throw new DomainError("Alguno de los tipos seleccionados ya no existe.");
  return additional;
}

export interface CreateResourceInput {
  title: string;
  description?: string | null;
  typeId: string;
  additionalTypeIds?: string[];
  programId: string;
  projectId?: string | null;
  workflowId?: string | null;
  state?: Resource["state"];
  priority?: Priority;
  languages?: string[];
  durationMinutes?: number | null;
  estimatedHours?: number | null;
  requestedAt?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  externalCode?: string | null;
  linkBasecamp?: string | null;
  linkKanbanize?: string | null;
  linkSharepoint?: string | null;
  version?: string;
  tags?: string[];
  assignments?: Record<string, string | null | undefined>;
}

export async function createResource(
  ex: Executor,
  input: CreateResourceInput,
  actorId: string | null,
  options: { createdAt?: Date; logAction?: string; importedCode?: string; codeOverride?: string } = {},
) {
  const [type] = await ex.select().from(resourceTypes).where(eq(resourceTypes.id, input.typeId));
  if (!type) throw new DomainError("Selecciona un tipo de challenge válido.");

  let workflowId = input.workflowId ?? null;
  if (!workflowId) {
    const [wf] = await ex
      .select({ id: workflows.id })
      .from(workflows)
      .orderBy(sql`${workflows.isDefault} desc`, workflows.createdAt)
      .limit(1);
    workflowId = wf?.id ?? null;
  }
  if (!workflowId) throw new DomainError("No hay flujos de producción configurados.");

  if (input.projectId) {
    const [project] = await ex.select().from(projects).where(eq(projects.id, input.projectId));
    if (!project || project.programId !== input.programId) {
      throw new DomainError("El journey no pertenece al programa seleccionado.");
    }
  }

  const id = newId();
  const override = options.codeOverride;
  const prefix = override?.endsWith("/") ? override : undefined;
  const generated = await generateResourceCode(ex, input, prefix ? `${prefix}CH{SEQ}` : undefined);
  const { seq } = generated;
  const code = options.importedCode ?? (prefix ? generated.code : override) ?? generated.code;
  if (override) {
    if (code.length > 40) throw new DomainError("El código no puede superar los 40 caracteres.");
    const [duplicate] = await ex.select({ id: resources.id }).from(resources).where(eq(resources.code, code));
    if (duplicate) throw new DomainError(`El código ${code} ya está en uso.`);
  }
  const estimatedHours = input.estimatedHours ?? 20;
  const createdAt = options.createdAt ?? new Date();

  await ex.insert(resources).values({
    id,
    code,
    seq,
    externalCode: input.externalCode || null,
    title: input.title.trim(),
    description: input.description || null,
    typeId: type.id,
    additionalTypeIds: await validateAdditionalTypes(ex, type.id, input.additionalTypeIds ?? []),
    programId: input.programId,
    projectId: input.projectId || null,
    workflowId,
    state: input.state ?? "active",
    priority: input.priority ?? "medium",
    languages: input.languages?.length ? input.languages : ["es"],
    durationMinutes: input.durationMinutes ?? null,
    estimatedHours,
    version: input.version ?? "1",
    tags: input.tags ?? [],
    linkBasecamp: input.linkBasecamp || null,
    linkKanbanize: input.linkKanbanize || null,
    linkSharepoint: input.linkSharepoint || null,
    requestedAt: input.requestedAt || todayISO(),
    startDate: input.startDate || null,
    dueDate: input.dueDate || null,
    deliveredAt: null,
    createdById: actorId,
    createdAt,
    updatedAt: createdAt,
  });
  const [program] = await ex.select({ code: programs.code }).from(programs).where(eq(programs.id, input.programId));
  await ex.insert(challenges).values({
    id, resourceId: id, name: input.title.trim(), status: INITIAL_PRODUCTION_STATUS,
    program: CHALLENGE_PROGRAMS.find((code) => code === program?.code.toUpperCase()),
  });

  const assignments = Object.fromEntries(
    Object.entries(input.assignments ?? {}).filter(([, userId]) => !!userId),
  ) as Record<string, string>;
  if (Object.keys(assignments).length) {
    await ex
      .insert(resourceAssignments)
      .values(Object.entries(assignments).map(([roleId, userId]) => ({ resourceId: id, roleId, userId })));
  }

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
  return createResource(
    ex,
    {
      title: `${source.title} (copia)`,
      description: source.description,
      typeId: source.typeId,
      additionalTypeIds: source.additionalTypeIds,
      programId: source.programId,
      projectId: source.projectId,
      workflowId: source.workflowId,
      state: "active",
      priority: source.priority,
      languages: source.languages,
      durationMinutes: source.durationMinutes,
      estimatedHours: source.estimatedHours,
      startDate: source.startDate,
      dueDate: source.dueDate,
      tags: source.tags,
      version: source.version,
      linkBasecamp: source.linkBasecamp,
      linkKanbanize: source.linkKanbanize,
      linkSharepoint: source.linkSharepoint,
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
  additionalTypeIds?: string[];
  programId?: string;
  projectId?: string | null;
  state?: Resource["state"];
  priority?: Priority;
  languages?: string[];
  durationMinutes?: number | null;
  estimatedHours?: number;
  requestedAt?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  deliveredAt?: string | null;
  externalCode?: string | null;
  linkBasecamp?: string | null;
  linkKanbanize?: string | null;
  linkSharepoint?: string | null;
  version?: string;
  tags?: string[];
  code?: string;
}

const SIMPLE_FIELDS: Record<string, string> = {
  title: "title",
  description: "description",
  languages: "languages",
  durationMinutes: "duration",
  estimatedHours: "hours",
  requestedAt: "requestedAt",
  startDate: "startDate",
  dueDate: "dueDate",
  deliveredAt: "deliveredAt",
  externalCode: "externalCode",
  linkBasecamp: "linkBasecamp",
  linkKanbanize: "linkKanbanize",
  linkSharepoint: "linkSharepoint",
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

  if (patch.state) {
    const [production] = await ex.select({ status: challenges.status }).from(challenges).where(eq(challenges.resourceId, id));
    if (isInProduction(production?.status ?? INITIAL_PRODUCTION_STATUS)) {
      throw new DomainError("Finaliza la producción antes de cambiar el estado de visualización.");
    }
    if (patch.state !== resource.state) {
      changes.state = patch.state;
      log.push({ ...base, action: "updated", field: "state", fromValue: resource.state, toValue: patch.state });
    }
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
  if (patch.additionalTypeIds || patch.typeId) {
    const primary = patch.typeId ?? resource.typeId;
    const additional = await validateAdditionalTypes(ex, primary, patch.additionalTypeIds ?? resource.additionalTypeIds);
    if (JSON.stringify(additional) !== JSON.stringify(resource.additionalTypeIds)) {
      changes.additionalTypeIds = additional;
      log.push({ ...base, action: "updated", field: "type", fromValue: resource.additionalTypeIds.join(", "), toValue: additional.join(", ") });
    }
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
        throw new DomainError("El journey no pertenece al programa del challenge.");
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

  if ("projectId" in changes || "programId" in changes) changes.journeyOrder = null;

  if (Object.keys(changes).length) {
    await ex.update(resources).set({ ...changes, ...touch() }).where(eq(resources.id, id));
  }

  await logActivity(ex, log);
}

export async function changeState(ex: Executor, id: string, state: Resource["state"], actorId: string | null) {
  const resource = await getResourceOrThrow(ex, id);
  if (resource.state === state) return;
  await updateResource(ex, id, { state }, actorId);
}

export async function changeWorkflow(
  ex: Executor,
  id: string,
  workflowId: string,
  actorId: string | null,
) {
  const resource = await getResourceOrThrow(ex, id);
  if (resource.workflowId === workflowId) return;
  const [workflow] = await ex.select({ name: workflows.name }).from(workflows).where(eq(workflows.id, workflowId));
  if (!workflow) throw new DomainError("Selecciona un flujo de producción existente.");
  await ex.update(resources).set({ workflowId, ...touch() }).where(eq(resources.id, id));
  await logActivity(ex, {
    resourceId: id,
    entityType: "resource",
    entityLabel: resource.code,
    userId: actorId,
    action: "updated",
    field: "workflow",
    fromValue: await nameOf(ex, workflows, resource.workflowId),
    toValue: workflow.name,
  });
}

export async function setAssignment(
  ex: Executor,
  resourceId: string,
  roleId: string,
  userId: string | null,
  actorId: string | null,
  syncProduction = true,
) {
  const resource = await getResourceOrThrow(ex, resourceId);
  const [role] = await ex.select({ key: roles.key }).from(roles).where(eq(roles.id, roleId));
  if (syncProduction && role && isTechnicalRole(role.key)) {
    const fields = TECHNICAL_ROLES[role.key];
    await ex.update(challenges).set({ [fields.user]: userId, [fields.person]: null })
      .where(eq(challenges.resourceId, resourceId));
  }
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

  await ex.update(resources).set(touch()).where(eq(resources.id, resourceId));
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

// ─── Dependencias ────────────────────────────────────────────────────────────

export async function addDependency(
  ex: Executor,
  resourceId: string,
  dependsOnId: string,
  actorId: string | null,
) {
  if (resourceId === dependsOnId) throw new DomainError("Un challenge no puede depender de sí mismo.");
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
