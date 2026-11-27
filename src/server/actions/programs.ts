"use server";

import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { ENTITY_STATES, programs, projects, resources } from "@/db/schema";
import { normalizeCode } from "@/lib/domain/coding";
import { requireAccess } from "../auth";
import { logActivity } from "../services/activity";
import { DomainError, newId, transact } from "../services/core";
import { colorSchema, isoDate, run } from "./run";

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
  description: z.string().trim().max(2000).nullable().optional(),
  color: colorSchema,
  state: z.enum(ENTITY_STATES).default("active"),
  ownerId: z.string().nullable().optional(),
});

export async function saveProgramAction(id: string | null, values: z.input<typeof programSchema>) {
  return run(async () => {
    const user = await requireAccess("editor");
    const data = programSchema.parse(values);
    return transact(async (tx) => {
      const [dup] = await tx
        .select({ id: programs.id })
        .from(programs)
        .where(id ? and(eq(programs.code, data.code), ne(programs.id, id)) : eq(programs.code, data.code));
      if (dup) throw new DomainError(`Ya existe un programa con el código ${data.code}.`);
      const programId = id ?? newId();
      if (id) await tx.update(programs).set(data).where(eq(programs.id, id));
      else await tx.insert(programs).values({ id: programId, ...data });
      await logActivity(tx, {
        entityType: "program",
        entityId: programId,
        entityLabel: `${data.code} · ${data.name}`,
        userId: user.id,
        action: id ? "updated" : "created",
      });
      return programId;
    });
  });
}

export async function deleteProgramAction(id: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(resources).where(eq(resources.programId, id));
      if (n > 0) throw new DomainError(`No se puede eliminar: el programa tiene ${n} recursos.`);
      const [program] = await tx.select().from(programs).where(eq(programs.id, id));
      await tx.delete(projects).where(eq(projects.programId, id));
      await tx.delete(programs).where(eq(programs.id, id));
      await logActivity(tx, {
        entityType: "program",
        entityId: id,
        entityLabel: program ? `${program.code} · ${program.name}` : id,
        userId: user.id,
        action: "deleted",
      });
    });
  });
}

const projectSchema = z.object({
  programId: z.string().min(1),
  name: z.string().trim().min(2, "El nombre es obligatorio").max(120),
  code,
  description: z.string().trim().max(2000).nullable().optional(),
  startDate: isoDate,
  endDate: isoDate,
  state: z.enum(ENTITY_STATES).default("active"),
});

export async function saveProjectAction(id: string | null, values: z.input<typeof projectSchema>) {
  return run(async () => {
    const user = await requireAccess("editor");
    const data = projectSchema.parse(values);
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      throw new DomainError("La fecha de fin no puede ser anterior a la de inicio.");
    }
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
      if (dup) throw new DomainError(`El programa ya tiene un proyecto con el código ${data.code}.`);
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
  });
}

export async function deleteProjectAction(id: string) {
  return run(async () => {
    const user = await requireAccess("editor");
    await transact(async (tx) => {
      const [project] = await tx.select().from(projects).where(eq(projects.id, id));
      await tx.update(resources).set({ projectId: null }).where(eq(resources.projectId, id));
      await tx.delete(projects).where(eq(projects.id, id));
      await logActivity(tx, {
        entityType: "project",
        entityId: id,
        entityLabel: project ? `${project.code} · ${project.name}` : id,
        userId: user.id,
        action: "deleted",
      });
    });
  });
}
