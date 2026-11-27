"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, PRIORITIES, resources } from "@/db/schema";
import { todayISO } from "@/lib/domain/dates";
import { requireAccess } from "../auth";
import { searchResources } from "../queries/resources";
import { DomainError, transact } from "../services/core";
import * as svc from "../services/resources";
import { idSchema, isoDate, run } from "./run";

const optionalText = z
  .string()
  .trim()
  .max(5000)
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

const createSchema = z.object({
  title: z.string().trim().min(2, "El título es obligatorio").max(200),
  description: optionalText,
  typeId: idSchema,
  programId: z.string().min(1, "Selecciona un programa"),
  projectId: z.string().nullable().optional(),
  workflowId: z.string().nullable().optional(),
  statusId: z.string().nullable().optional(),
  priority: z.enum(PRIORITIES).default("medium"),
  language: z.string().default("es"),
  durationMinutes: z.coerce.number().int().min(0).max(10000).nullable().optional(),
  estimatedHours: z.coerce.number().min(0).max(5000).nullable().optional(),
  requestedAt: isoDate,
  startDate: isoDate,
  dueDate: isoDate,
  externalCode: optionalText,
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
  assignments: z.record(z.string(), z.string().nullable()).default({}),
});

export type CreateResourceValues = z.input<typeof createSchema>;

export async function createResourceAction(values: CreateResourceValues) {
  return run(async () => {
    const user = await requireAccess("editor");
    const input = createSchema.parse(values);
    if (input.startDate && input.dueDate && input.dueDate < input.startDate) {
      throw new DomainError("El deadline no puede ser anterior a la fecha de inicio.");
    }
    return transact((tx) =>
      svc.createResource(
        tx,
        { ...input, assignments: input.assignments as Record<string, string | null> },
        user.id,
      ),
    );
  });
}

const patchSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: optionalText,
    typeId: idSchema,
    programId: idSchema,
    projectId: z.string().nullable(),
    statusId: idSchema,
    priority: z.enum(PRIORITIES),
    language: z.string(),
    durationMinutes: z.coerce.number().int().min(0).max(10000).nullable(),
    estimatedHours: z.coerce.number().min(0).max(5000),
    requestedAt: isoDate,
    startDate: isoDate,
    dueDate: isoDate,
    deliveredAt: isoDate,
    externalCode: optionalText,
    version: z.string().trim().max(20),
    tags: z.array(z.string().trim().max(40)).max(20),
    code: z.string().trim().min(1).max(40),
  })
  .partial();

export type ResourcePatchValues = z.input<typeof patchSchema>;

export async function updateResourceAction(id: string, values: ResourcePatchValues) {
  return run(async () => {
    const user = await requireAccess("editor");
    const patch = patchSchema.parse(values);
    await transact((tx) => svc.updateResource(tx, id, patch as svc.ResourcePatch, user.id));
  });
}

export async function bulkUpdateAction(ids: string[], values: ResourcePatchValues & { assign?: { roleId: string; userId: string | null } }) {
  return run(async () => {
    const user = await requireAccess("editor");
    const { assign, ...rest } = values;
    const patch = patchSchema.parse(rest);
    await transact(async (tx) => {
      for (const id of ids) {
        if (Object.keys(patch).length) await svc.updateResource(tx, id, patch as svc.ResourcePatch, user.id);
        if (assign) await svc.setAssignment(tx, id, assign.roleId, assign.userId, user.id);
      }
    });
    return ids.length;
  });
}

export async function setAssignmentAction(resourceId: string, roleId: string, userId: string | null) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact((tx) => svc.setAssignment(tx, resourceId, roleId, userId || null, user.id));
  });
}

export async function moveToStageAction(resourceId: string, stageId: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact((tx) => svc.moveToStage(tx, resourceId, stageId, user.id));
  });
}

export async function changeWorkflowAction(resourceId: string, workflowId: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact((tx) => svc.changeWorkflow(tx, resourceId, workflowId, user.id));
  });
}

export async function transitionStageAction(resourceStageId: string, command: svc.StageCommand) {
  return run(async () => {
    const user = await requireAccess("editor");
    z.enum(["start", "complete", "reopen", "skip"]).parse(command);
    await transact((tx) => svc.transitionStage(tx, resourceStageId, command, user.id));
  });
}

const stagePatchSchema = z
  .object({
    assigneeId: z.string().nullable(),
    plannedStart: isoDate,
    plannedEnd: isoDate,
    estimatedHours: z.coerce.number().min(0).max(2000),
  })
  .partial();

export async function updateStageAction(resourceStageId: string, values: z.input<typeof stagePatchSchema>) {
  return run(async () => {
    const user = await requireAccess("editor");
    const patch = stagePatchSchema.parse(values);
    await transact((tx) =>
      svc.updateStage(
        tx,
        resourceStageId,
        patch as Parameters<typeof svc.updateStage>[2],
        user.id,
      ),
    );
  });
}

export async function replanAction(resourceId: string, fromDate?: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    const from = fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? fromDate : todayISO();
    await transact((tx) => svc.replanStages(tx, resourceId, from, user.id));
  });
}

export async function addDependencyAction(resourceId: string, dependsOnId: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact((tx) => svc.addDependency(tx, resourceId, dependsOnId, user.id));
  });
}

export async function removeDependencyAction(resourceId: string, dependsOnId: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact((tx) => svc.removeDependency(tx, resourceId, dependsOnId, user.id));
  });
}

export async function addCommentAction(resourceId: string, body: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    const text = z.string().trim().min(1, "Escribe un comentario").max(5000).parse(body);
    await transact((tx) => svc.addComment(tx, resourceId, text, user.id));
  });
}

export async function deleteCommentAction(commentId: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    const [comment] = await db.select().from(comments).where(eq(comments.id, commentId));
    if (!comment) return;
    if (comment.userId !== user.id && user.access !== "admin") {
      throw new DomainError("Solo puedes eliminar tus propios comentarios.");
    }
    await db.delete(comments).where(eq(comments.id, commentId));
  });
}

export async function deleteResourcesAction(ids: string[]) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact(async (tx) => {
      for (const id of ids) await svc.deleteResource(tx, id, user.id);
    });
    return ids.length;
  });
}

export async function duplicateResourceAction(id: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    return transact((tx) => svc.duplicateResource(tx, id, user.id));
  });
}

export async function regenerateCodeAction(id: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact(async (tx) => {
      const [r] = await tx.select().from(resources).where(eq(resources.id, id));
      if (!r) throw new DomainError("El recurso no existe.");
      const { code, seq } = await svc.generateResourceCode(tx, r);
      await tx.update(resources).set({ seq }).where(eq(resources.id, id));
      await svc.updateResource(tx, id, { code }, user.id);
    });
  });
}

export async function searchResourcesAction(term: string) {
  return searchResources(term);
}
