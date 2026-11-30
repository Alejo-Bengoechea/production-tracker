"use server";

import { and, asc, count, eq, inArray, isNull, max, ne, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { ENTITY_STATES, PROGRAM_STATES, programResponsibles, programs, projects, resources } from "@/db/schema";
import { normalizeCode } from "@/lib/domain/coding";
import { requireAccess } from "../auth";
import { logActivity } from "../services/activity";
import { DomainError, newId, transact } from "../services/core";
import { updateResource } from "../services/resources";
import { colorSchema, idSchema, run } from "./run";

const challengeMove = z.object({
  programId: idSchema,
  destinationProgramId: idSchema.optional(),
  resourceIds: z.array(idSchema).min(1),
  projectId: idSchema.nullable(),
  beforeId: idSchema.nullable(),
});

export async function moveProgramChallengeAction(values: z.input<typeof challengeMove>) {
  return run(async () => {
    const user = await requireAccess("manager");
    const { programId, destinationProgramId = programId, resourceIds, projectId, beforeId } = challengeMove.parse(values);
    const ids = [...new Set(resourceIds)];
    await transact(async (tx) => {
      const moving = await tx.select({ id: resources.id, projectId: resources.projectId }).from(resources)
        .where(and(inArray(resources.id, ids), eq(resources.programId, programId)));
      if (moving.length !== ids.length) throw new DomainError("Algún challenge ya no pertenece a este programa.");

      if (destinationProgramId !== programId) {
        const [destinationProgram] = await tx.select({ id: programs.id }).from(programs)
          .where(eq(programs.id, destinationProgramId));
        if (!destinationProgram) throw new DomainError("El programa de destino ya no existe.");
      }
      if (projectId) {
        const [journey] = await tx.select({ id: projects.id }).from(projects)
          .where(and(eq(projects.id, projectId), eq(projects.programId, destinationProgramId)));
        if (!journey) throw new DomainError("El Journey no pertenece al programa de destino.");
      }

      const destination = await tx.select({ id: resources.id, order: resources.journeyOrder }).from(resources)
        .where(and(
          eq(resources.programId, destinationProgramId),
          projectId ? eq(resources.projectId, projectId) : isNull(resources.projectId),
          notInArray(resources.id, ids),
        ))
        .orderBy(sql`${resources.journeyOrder} is null`, asc(resources.journeyOrder),
          sql`${resources.dueDate} is null`, asc(resources.dueDate), asc(resources.code));
      const index = beforeId === null ? destination.length : destination.findIndex((row) => row.id === beforeId);
      if (index < 0) throw new DomainError("El challenge de referencia ya no está en este destino.");

      for (const resource of moving) {
        if (destinationProgramId !== programId || resource.projectId !== projectId) {
          await updateResource(tx, resource.id, { programId: destinationProgramId, projectId }, user.id);
        }
      }
      destination.splice(index, 0, ...ids.map((id) => ({ id, order: null })));
      for (const [journeyOrder, row] of destination.entries()) {
        if (row.order !== journeyOrder) {
          await tx.update(resources).set({ journeyOrder }).where(eq(resources.id, row.id));
        }
      }
    });
  }, { paths: ["/programas"] });
}

const code = z
  .string()
  .trim()
  .min(1, "El código es obligatorio")
  .transform(normalizeCode)
  .refine((v) => v.length >= 1, "Código no válido");

const programSchema = z.object({
  clientId: z.string().min(1, "Selecciona un cliente"),
  name: z.string().trim().min(2, "El nombre es obligatorio").max(120),
  code,
  color: colorSchema,
  state: z.enum(PROGRAM_STATES).default("active"),
  defaultChallengeCode: z.string().trim().max(200).transform((value) => value || null),
});

export async function saveProgramAction(id: string | null, values: z.input<typeof programSchema>) {
  return run(async () => {
    const user = await requireAccess("manager");
    const data = programSchema.parse(values);
    return transact(async (tx) => {
      const [dup] = await tx
        .select({ id: programs.id })
        .from(programs)
        .where(id ? and(eq(programs.code, data.code), ne(programs.id, id)) : eq(programs.code, data.code));
      if (dup) throw new DomainError(`Ya existe un programa con el código ${data.code}.`);
      const programId = id ?? newId();
      if (id) await tx.update(programs).set(data).where(eq(programs.id, id));
      else {
        const [{ lastOrder }] = await tx
          .select({ lastOrder: max(programs.sortOrder) })
          .from(programs)
          .where(eq(programs.clientId, data.clientId));
        await tx.insert(programs).values({ id: programId, ...data, sortOrder: (lastOrder ?? -1) + 1 });
      }
      await logActivity(tx, {
        entityType: "program",
        entityId: programId,
        entityLabel: `${data.code} · ${data.name}`,
        userId: user.id,
        action: id ? "updated" : "created",
      });
      return programId;
    });
  }, { paths: ["/programas"] });
}

/** Persiste el orden visual sin permitir cruces entre clientes. */
export async function reorderProgramsAction(clientId: string, orderedIds: string[]) {
  return run(async () => {
    await requireAccess("manager");
    const parsedClientId = z.string().min(1).parse(clientId);
    const ids = z.array(z.string().min(1)).min(1).parse(orderedIds);
    if (new Set(ids).size !== ids.length) throw new DomainError("El orden contiene programas duplicados.");
    await transact(async (tx) => {
      const rows = await tx
        .select({ id: programs.id })
        .from(programs)
        .where(and(eq(programs.clientId, parsedClientId), inArray(programs.id, ids)));
      if (rows.length !== ids.length) {
        throw new DomainError("Solo puedes reordenar programas del mismo cliente.");
      }
      for (const [sortOrder, programId] of ids.entries()) {
        await tx.update(programs).set({ sortOrder }).where(eq(programs.id, programId));
      }
    });
  });
}

export async function deleteProgramAction(id: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(resources).where(eq(resources.programId, id));
      if (n > 0) throw new DomainError(`No se puede eliminar: el programa tiene ${n} challenges.`);
      const [program] = await tx.select().from(programs).where(eq(programs.id, id));
      await tx.delete(projects).where(eq(projects.programId, id));
      await tx.delete(programResponsibles).where(eq(programResponsibles.programId, id));
      await tx.delete(programs).where(eq(programs.id, id));
      await logActivity(tx, {
        entityType: "program",
        entityId: id,
        entityLabel: program ? `${program.code} · ${program.name}` : id,
        userId: user.id,
        action: "deleted",
      });
    });
  }, { paths: ["/programas"] });
}

const projectSchema = z.object({
  programId: z.string().min(1),
  name: z.string().trim().min(2, "El nombre es obligatorio").max(120),
  code,
  state: z.enum(ENTITY_STATES).default("active"),
});

export async function saveProjectAction(id: string | null, values: z.input<typeof projectSchema>) {
  return run(async () => {
    const user = await requireAccess("manager");
    const data = projectSchema.parse(values);
    return transact(async (tx) => {
      const [dup] = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(
            eq(projects.programId, data.programId),
            eq(projects.code, data.code),
            ...(id ? [ne(projects.id, id)] : []),
          ),
        );
      if (dup) throw new DomainError(`El programa ya tiene un journey con el código ${data.code}.`);
      const projectId = id ?? newId();
      if (id) await tx.update(projects).set(data).where(eq(projects.id, id));
      else await tx.insert(projects).values({ id: projectId, ...data });
      await logActivity(tx, {
        entityType: "project",
        entityId: projectId,
        entityLabel: `${data.code} · ${data.name}`,
        userId: user.id,
        action: id ? "updated" : "created",
      });
      return projectId;
    });
  }, { paths: ["/programas"] });
}

export async function deleteProjectAction(id: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(resources).where(eq(resources.projectId, id));
      if (n > 0) throw new DomainError(`No se puede eliminar: el Journey contiene ${n} challenges.`);
      const [project] = await tx.select().from(projects).where(eq(projects.id, id));
      await tx.delete(projects).where(eq(projects.id, id));
      await logActivity(tx, {
        entityType: "project",
        entityId: id,
        entityLabel: project ? `${project.code} · ${project.name}` : id,
        userId: user.id,
        action: "deleted",
      });
    });
  }, { paths: ["/programas"] });
}
