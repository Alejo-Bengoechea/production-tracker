"use server";

import { and, eq, isNotNull, ne } from "drizzle-orm";
import { z } from "zod";
import { people, vacations, VACATION_STATUSES } from "@/db/schema";
import { isISODate } from "@/lib/domain/dates";
import { getCurrentUser, requireAccess } from "../auth";
import { DomainError, newId, transact } from "../services/core";
import { idSchema, run } from "./run";

const interval = z.object({
  start: z.string().refine(isISODate, "Introduce una fecha de inicio válida."),
  end: z.string().refine(isISODate, "Introduce una fecha de fin válida."),
}).refine(({ start, end }) => start <= end, "La fecha de fin debe ser igual o posterior al inicio.");
const paths = ["/vacaciones", "/recursos"];

export async function requestVacationAction(values: unknown) {
  return run(async () => {
    const user = await getCurrentUser();
    const period = interval.parse(values);
    await transact((tx) => tx.insert(vacations).values({ id: newId(), userId: user.id, ...period, status: "pending" }));
  }, { paths });
}

export async function updateOwnVacationAction(id: string, values: unknown) {
  return run(async () => {
    const user = await getCurrentUser();
    const period = interval.parse(values);
    await transact(async (tx) => {
      const owner = and(eq(vacations.id, idSchema.parse(id)), eq(vacations.userId, user.id));
      const [current] = await tx.select({ start: vacations.start, end: vacations.end }).from(vacations).where(owner);
      if (!current) throw new DomainError("Solo puedes editar tus propias vacaciones.");
      if (current.start !== period.start || current.end !== period.end) {
        await tx.update(vacations).set({ ...period, status: "pending" }).where(owner);
      }
    });
  }, { paths });
}

export async function deleteOwnVacationAction(id: string) {
  return run(async () => {
    const user = await getCurrentUser();
    const removed = await transact((tx) => tx.delete(vacations)
      .where(and(eq(vacations.id, idSchema.parse(id)), eq(vacations.userId, user.id))).returning({ id: vacations.id }));
    if (!removed.length) throw new DomainError("Solo puedes eliminar tus propias vacaciones.");
  }, { paths });
}

export async function savePersonVacationAction(id: string | null, values: unknown) {
  return run(async () => {
    await requireAccess("manager");
    const { personId, status, ...dates } = z.object({
      personId: idSchema,
      status: z.enum(VACATION_STATUSES),
      start: z.string(), end: z.string(),
    }).parse(values);
    const period = interval.parse(dates);
    await transact(async (tx) => {
      const [person] = await tx.select({ id: people.id }).from(people)
        .where(and(eq(people.id, personId), ne(people.category, "client")));
      if (!person) throw new DomainError("Selecciona un colaborador externo.");
      const data = { personId, status, ...period };
      if (id) {
        const changed = await tx.update(vacations).set(data)
          .where(and(eq(vacations.id, id), isNotNull(vacations.personId))).returning({ id: vacations.id });
        if (!changed.length) throw new DomainError("La ausencia de la persona asignable ya no existe.");
      } else await tx.insert(vacations).values({ id: newId(), ...data });
    });
  }, { paths });
}

export async function deletePersonVacationAction(id: string) {
  return run(async () => {
    await requireAccess("manager");
    const removed = await transact((tx) => tx.delete(vacations)
      .where(and(eq(vacations.id, idSchema.parse(id)), isNotNull(vacations.personId))).returning({ id: vacations.id }));
    if (!removed.length) throw new DomainError("Solo se pueden eliminar vacaciones de personas asignables.");
  }, { paths });
}

export async function reviewVacationAction(id: string, decision: "approved" | "rejected") {
  return run(async () => {
    await requireAccess("admin");
    const status = z.enum(["approved", "rejected"]).parse(decision);
    const changed = await transact((tx) => tx.update(vacations).set({ status }).where(and(
      eq(vacations.id, idSchema.parse(id)), isNotNull(vacations.userId),
    )).returning({ id: vacations.id }));
    if (!changed.length) throw new DomainError("La solicitud de Netex ya no existe.");
  }, { paths });
}
