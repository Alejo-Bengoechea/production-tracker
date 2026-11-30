"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, ENTITY_STATES, PRIORITIES, resources } from "@/db/schema";
import { CHALLENGE_VERSION_RE } from "@/lib/constants";
import { hasAccess, requireAccess } from "../auth";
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

const versionSchema = z.string().trim().regex(CHALLENGE_VERSION_RE, "La versión debe ser un número entero positivo.");

const createSchema = z.object({
  title: z.string().trim().min(2, "El título es obligatorio").max(200),
  version: versionSchema.optional(),
  description: optionalText,
  typeId: idSchema,
  additionalTypeIds: z.array(idSchema).optional(),
  programId: z.string().min(1, "Selecciona un programa"),
  projectId: z.string().nullable().optional(),
  workflowId: z.string().nullable().optional(),
  state: z.enum(ENTITY_STATES).optional(),
  priority: z.enum(PRIORITIES).default("medium"),
  languages: z.array(z.string()).min(1, "Selecciona al menos un idioma").default(["es"]),
  durationMinutes: z.coerce.number().int().min(0).max(10000).nullable().optional(),
  estimatedHours: z.coerce.number().min(0).max(5000).nullable().optional(),
  requestedAt: isoDate,
  startDate: isoDate,
  dueDate: isoDate,
  code: z.string().trim().min(1).max(40).optional(),
  linkBasecamp: optionalText,
  linkKanbanize: optionalText,
  linkSharepoint: optionalText,
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
  assignments: z.record(z.string(), z.string().nullable()).default({}),
});

export type CreateResourceValues = z.input<typeof createSchema>;

export async function createResourceAction(values: CreateResourceValues) {
  return run(async () => {
    const user = await requireAccess("manager");
    const input = createSchema.parse(values);
    if (input.startDate && input.dueDate && input.dueDate < input.startDate) {
      throw new DomainError("El deadline no puede ser anterior a la fecha de inicio.");
    }
    return transact((tx) =>
      svc.createResource(
        tx,
        { ...input, assignments: input.assignments as Record<string, string | null> },
        user.id,
        { codeOverride: input.code?.toUpperCase() },
      ),
    );
  }, { paths: ["/recursos"] });
}

const patchSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: optionalText,
    typeId: idSchema,
    additionalTypeIds: z.array(idSchema),
    programId: z.never().optional(),
    projectId: z.string().nullable(),
    state: z.enum(ENTITY_STATES),
    priority: z.enum(PRIORITIES),
    languages: z.array(z.string()).min(1, "Selecciona al menos un idioma"),
    durationMinutes: z.coerce.number().int().min(0).max(10000).nullable(),
    estimatedHours: z.coerce.number().min(0).max(5000),
    requestedAt: isoDate,
    startDate: isoDate,
    dueDate: isoDate,
    deliveredAt: isoDate,
    linkBasecamp: optionalText,
    linkKanbanize: optionalText,
    linkSharepoint: optionalText,
    version: versionSchema,
    tags: z.array(z.string().trim().max(40)).max(20),
    code: z.string().trim().min(1).max(40),
  })
  .partial();

export type ResourcePatchValues = z.input<typeof patchSchema>;

export async function updateResourceAction(id: string, values: ResourcePatchValues) {
  return run(async () => {
    const user = await requireAccess("manager");
    const patch = patchSchema.parse(values);
    await transact((tx) => svc.updateResource(tx, id, patch as svc.ResourcePatch, user.id));
  }, { paths: values?.state ? ["/", "/recursos", "/programas", `/recursos/${id}`] : undefined });
}

export async function moveResourceFromDetailAction(id: string, programId: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    const destination = idSchema.parse(programId);
    await transact((tx) => svc.updateResource(tx, id, { programId: destination }, user.id));
  }, { paths: ["/recursos", "/programas", `/recursos/${id}`] });
}

export async function bulkUpdateAction(ids: string[], values: ResourcePatchValues & { assign?: { roleId: string; userId: string | null } }) {
  return run(async () => {
    const user = await requireAccess("manager");
    const { assign, ...rest } = values;
    const patch = patchSchema.parse(rest);
    await transact(async (tx) => {
      for (const id of ids) {
        if (Object.keys(patch).length) await svc.updateResource(tx, id, patch as svc.ResourcePatch, user.id);
        if (assign) await svc.setAssignment(tx, id, assign.roleId, assign.userId, user.id);
      }
    });
    return ids.length;
  }, { paths: values?.state ? ["/", "/recursos", "/programas"] : undefined });
}

export async function setAssignmentAction(resourceId: string, roleId: string, userId: string | null) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact((tx) => svc.setAssignment(tx, resourceId, roleId, userId || null, user.id));
  });
}

export async function changeStateAction(resourceId: string, state: (typeof ENTITY_STATES)[number]) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact((tx) => svc.changeState(tx, resourceId, z.enum(ENTITY_STATES).parse(state), user.id));
  }, { paths: ["/", "/recursos", "/programas", `/recursos/${resourceId}`] });
}

export async function changeWorkflowAction(resourceId: string, workflowId: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact((tx) => svc.changeWorkflow(tx, resourceId, idSchema.parse(workflowId), user.id));
  }, { paths: ["/recursos", "/configuracion/flujos", "/", "/equipo", "/vacaciones", `/recursos/${resourceId}`] });
}

export async function addDependencyAction(resourceId: string, dependsOnId: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact((tx) => svc.addDependency(tx, resourceId, dependsOnId, user.id));
  });
}

export async function removeDependencyAction(resourceId: string, dependsOnId: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact((tx) => svc.removeDependency(tx, resourceId, dependsOnId, user.id));
  });
}

export async function addCommentAction(resourceId: string, body: string) {
  return run(async () => {
    const user = await requireAccess("member");
    const text = z.string().trim().min(1, "Escribe un comentario").max(5000).parse(body);
    await transact((tx) => svc.addComment(tx, resourceId, text, user.id));
  });
}

export async function deleteCommentAction(commentId: string) {
  return run(async () => {
    const user = await requireAccess("member");
    const [comment] = await db.select().from(comments).where(eq(comments.id, commentId));
    if (!comment) return;
    if (comment.userId !== user.id && !hasAccess(user, "admin")) {
      throw new DomainError("Solo puedes eliminar tus propios comentarios.");
    }
    await db.delete(comments).where(eq(comments.id, commentId));
  });
}

export async function deleteResourcesAction(ids: string[]) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact(async (tx) => {
      for (const id of ids) await svc.deleteResource(tx, id, user.id);
    });
    return ids.length;
  });
}

export async function duplicateResourceAction(id: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    return transact((tx) => svc.duplicateResource(tx, id, user.id));
  });
}

export async function regenerateCodeAction(id: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact(async (tx) => {
      const [r] = await tx.select().from(resources).where(eq(resources.id, id));
      if (!r) throw new DomainError("El challenge no existe.");
      const { code, seq } = await svc.generateResourceCode(tx, r);
      await tx.update(resources).set({ seq }).where(eq(resources.id, id));
      await svc.updateResource(tx, id, { code }, user.id);
    });
  });
}

export async function searchResourcesAction(term: string) {
  await requireAccess("viewer");
  return searchResources(term);
}
