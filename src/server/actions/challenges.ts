"use server";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Executor } from "@/db";
import {
  CHALLENGE_PROGRAMS,
  CHALLENGE_PROJECTS,
  CHALLENGE_PROJECT_VALUES,
  challenges,
  people,
  programs,
  resources,
  roles,
  CHALLENGE_STATUSES,
  users,
  workflows,
  type Challenge,
} from "@/db/schema";
import { CHALLENGE_STATUS_META } from "@/lib/domain/challenge-pipeline";
import { isISODate, todayISO } from "@/lib/domain/dates";
import { TECHNICAL_ROLES } from "@/lib/domain/production-roles";
import { displayStateAfterStatusChange, FINAL_PRODUCTION_STATUS, INITIAL_PRODUCTION_STATUS } from "@/lib/domain/challenge-state";
import { requireAccess } from "../auth";
import { logActivity } from "../services/activity";
import { DomainError, transact } from "../services/core";
import { run } from "./run";
import { setAssignment } from "../services/resources";

/** El nombre no se incluye: una vez creado, el challenge no se puede renombrar. */
const patchSchema = z
  .object({
    status: z.enum(CHALLENGE_STATUSES),
    project: z.enum(CHALLENGE_PROJECT_VALUES).nullable(),
    startDate: z.string().refine(isISODate, "Fecha no válida.").nullable(),
    releaseWeek: z.coerce.number().int().min(1, "Semana 1–53").max(53, "Semana 1–53").nullable(),
    distributed: z.boolean(),
    diId: z.string().min(1).nullable(),
    diUserId: z.string().min(1).nullable(),
    pmId: z.string().min(1).nullable(),
    dgId: z.string().min(1).nullable(),
    dgUserId: z.string().min(1).nullable(),
    qaId: z.string().min(1).nullable(),
    qaUserId: z.string().min(1).nullable(),
  })
  .strict()
  .partial();

const FIELD_LABEL: Record<string, string> = {
  status: "status",
  project: "project",
  startDate: "startDate",
  releaseWeek: "release",
  distributed: "distributed",
  diId: "DI",
  diUserId: "DI",
  pmId: "PM",
  dgId: "DG",
  dgUserId: "DG",
  qaId: "QA",
  qaUserId: "QA",
};

async function display(ex: Executor, field: string, value: unknown): Promise<string | null> {
  if (value === null || value === undefined || value === "") return null;
  if (field === "status") return CHALLENGE_STATUS_META[value as Challenge["status"]].label;
  if (field === "releaseWeek") return `WK ${value}`;
  if (field === "distributed") return value ? "Sí" : "No";
  if (field.endsWith("Id")) {
    const table = field === "diId" || field === "dgId" || field === "qaId" ? people : users;
    const [user] = await ex.select({ name: table.name }).from(table).where(eq(table.id, String(value)));
    return user?.name ?? null;
  }
  return String(value);
}

export async function addChallengeToTrackerAction(id: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    const resourceId = z.string().min(1).parse(id);
    return transact(async (tx) => {
      const [resource] = await tx.select({ title: resources.title, programCode: programs.code })
        .from(resources).innerJoin(programs, eq(programs.id, resources.programId)).where(eq(resources.id, resourceId));
      if (!resource) throw new DomainError("El challenge no existe en el catálogo.");
      const [current] = await tx.select().from(challenges).where(eq(challenges.resourceId, resourceId));
      if (current?.inTracker) throw new DomainError("El challenge ya está en el tracker.");
      const [last] = await tx.select({ s: challenges.sortOrder }).from(challenges).orderBy(desc(challenges.sortOrder)).limit(1);
      const challengeId = current?.id ?? resourceId;
      const placement = { inTracker: true, sortOrder: (last?.s ?? -1) + 1, updatedAt: new Date() };
      if (current) {
        await tx.update(challenges).set(placement).where(eq(challenges.id, challengeId));
      } else {
        const program = CHALLENGE_PROGRAMS.find((value) => value === resource.programCode.toUpperCase());
        await tx.insert(challenges).values({ ...placement, id: challengeId, resourceId, name: resource.title, program, status: INITIAL_PRODUCTION_STATUS });
      }
      await logActivity(tx, {
        entityType: "challenge",
        entityId: challengeId,
        entityLabel: resource.title,
        userId: user.id,
        action: "tracker_added",
      });
      return challengeId;
    });
  }, { paths: ["/", "/recursos"] });
}

export async function updateChallengeAction(id: string, values: z.input<typeof patchSchema>) {
  return run(async () => {
    const user = await requireAccess("manager");
    const patch = patchSchema.parse(values);
    await transact(async (tx) => {
      const [current] = await tx.select().from(challenges).where(eq(challenges.id, id));
      if (!current) throw new DomainError("El challenge no existe.");
      if (patch.startDate !== undefined && current.resourceId) {
        const [resource] = await tx.select({ startDate: resources.startDate }).from(resources).where(eq(resources.id, current.resourceId));
        current.startDate = resource?.startDate ?? null;
      }
      const normalizedPatch = { ...patch };
      for (const [role, fields] of Object.entries(TECHNICAL_ROLES)) {
        const personId = patch[fields.person];
        const userId = patch[fields.user];
        if (personId === undefined && userId === undefined) continue;
        if (personId && userId) throw new DomainError(`Selecciona una sola persona para ${role}.`);
        if (personId) {
          const [person] = await tx.select().from(people).where(eq(people.id, personId));
          if (!person?.active || person.category !== role) throw new DomainError(`Selecciona una persona activa de tipo ${role}.`);
        }
        if (userId) {
          const [account] = await tx.select().from(users).where(eq(users.id, userId));
          if (!account?.active || account.kind !== "account") throw new DomainError("Selecciona un usuario activo de Netex.");
        }
        normalizedPatch[fields.person] = personId ?? null;
        normalizedPatch[fields.user] = userId ?? null;
        if (current.resourceId) {
          const [productionRole] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.key, role));
          if (productionRole) await setAssignment(tx, current.resourceId, productionRole.id, userId ?? null, user.id, false);
        }
      }
      if (
        normalizedPatch.project &&
        !(CHALLENGE_PROJECTS[current.program] as readonly string[]).includes(normalizedPatch.project)
      ) {
        throw new DomainError("El journey no pertenece al programa seleccionado.");
      }
      const completedAt =
        normalizedPatch.status === FINAL_PRODUCTION_STATUS && current.status !== FINAL_PRODUCTION_STATUS
          ? todayISO()
          : normalizedPatch.status && normalizedPatch.status !== FINAL_PRODUCTION_STATUS && current.status === FINAL_PRODUCTION_STATUS
            ? null
            : current.completedAt;
      await tx.update(challenges).set({ ...normalizedPatch, completedAt, updatedAt: new Date() }).where(eq(challenges.id, id));
      const resetDisplay = normalizedPatch.status && displayStateAfterStatusChange(current.status, normalizedPatch.status) === "active";
      if (current.resourceId && (resetDisplay || normalizedPatch.startDate !== undefined)) {
        await tx.update(resources).set({ state: resetDisplay ? "active" : undefined, startDate: normalizedPatch.startDate, updatedAt: new Date() })
          .where(eq(resources.id, current.resourceId));
      }
      const changed = Object.entries(normalizedPatch).filter(([k, v]) => (current as Record<string, unknown>)[k] !== v);
      const entries = [];
      for (const [k, v] of changed) {
        entries.push({
          entityType: "challenge",
          entityId: id,
          entityLabel: current.name,
          userId: user.id,
          action: "updated",
          field: FIELD_LABEL[k],
          fromValue: await display(tx, k, (current as Record<string, unknown>)[k]),
          toValue: await display(tx, k, v),
        });
      }
      await logActivity(tx, entries);
    });
  }, { paths: ["/", "/recursos", "/programas", "/equipo", "/vacaciones"] });
}

/** Ajusta (o devuelve a automático con `null`) la fecha de un hito concreto. */
export async function setMilestoneDateAction(id: string, key: string, date: string | null) {
  return run(async () => {
    const user = await requireAccess("manager");
    if (date !== null && !isISODate(date)) throw new DomainError("Fecha no válida.");
    await transact(async (tx) => {
      const [result] = await tx.select({ current: challenges, stages: workflows.stages }).from(challenges)
        .innerJoin(resources, eq(challenges.resourceId, resources.id))
        .innerJoin(workflows, eq(resources.workflowId, workflows.id)).where(eq(challenges.id, id));
      if (!result) throw new DomainError("El challenge no existe.");
      const { current, stages } = result;
      const milestone = stages.flatMap(({ steps }) => steps).slice(1).find((step) => step.key === key);
      if (!milestone) throw new DomainError("El paso no pertenece al flujo de este challenge.");
      const overrides = { ...current.overrides };
      if (date) overrides[key] = date;
      else delete overrides[key];
      await tx.update(challenges).set({ overrides, updatedAt: new Date() }).where(eq(challenges.id, id));
      await logActivity(tx, {
        entityType: "challenge",
        entityId: id,
        entityLabel: current.name,
        userId: user.id,
        action: "updated",
        field: `milestone:${milestone.owner} ${milestone.name}`,
        fromValue: current.overrides[key] ?? "automática",
        toValue: date ?? "automática",
      });
    });
  }, { paths: ["/", "/recursos", "/vacaciones"] });
}

/** Reordena únicamente las posiciones ocupadas por las filas seleccionadas. */
export async function reorderChallengesAction(orderedIds: string[]) {
  return run(async () => {
    await requireAccess("manager");
    const ids = z.array(z.string().min(1)).min(1).parse(orderedIds);
    await transact(async (tx) => {
      const slots = await tx.select({ sortOrder: challenges.sortOrder, clientId: programs.clientId, workflowId: resources.workflowId }).from(challenges)
        .innerJoin(resources, eq(challenges.resourceId, resources.id))
        .innerJoin(programs, eq(resources.programId, programs.id))
        .where(and(inArray(challenges.id, ids), eq(challenges.inTracker, true)))
        .orderBy(asc(challenges.sortOrder));
      if (slots.length !== ids.length) throw new DomainError("La lista del tracker ha cambiado.");
      if (slots.some(({ clientId, workflowId }) => clientId !== slots[0].clientId || workflowId !== slots[0].workflowId)) {
        throw new DomainError("Solo se pueden reordenar challenges del mismo cliente y flujo.");
      }
      for (const [i, id] of ids.entries()) {
        await tx.update(challenges).set({ sortOrder: slots[i].sortOrder }).where(eq(challenges.id, id));
      }
    });
  });
}

export async function removeChallengeFromTrackerAction(id: string) {
  return run(async () => {
    const user = await requireAccess("manager");
    await transact(async (tx) => {
      const [current] = await tx.select().from(challenges).where(eq(challenges.id, id));
      if (!current) return;
      await tx.update(challenges).set({ inTracker: false, updatedAt: new Date() }).where(eq(challenges.id, id));
      await logActivity(tx, {
        entityType: "challenge",
        entityId: id,
        entityLabel: current.name,
        userId: user.id,
        action: "tracker_removed",
      });
    });
  }, { paths: ["/", "/recursos"] });
}
