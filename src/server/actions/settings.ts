"use server";

import { and, asc, count, eq, gt, lt, ne, desc, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import {
  ACCESS_LEVELS,
  accountCredentials,
  accountSessions,
  challenges,
  clients,
  ENTITY_STATES,
  financeServices,
  people,
  personRoles,
  PEOPLE_CATEGORIES,
  programs,
  resources,
  resourceTypes,
  userRoles,
  users,
  workflows,
} from "@/db/schema";
import { normalizeCode } from "@/lib/domain/coding";
import { WORKFLOW_OWNERS } from "@/lib/domain/workflow-definition";
import { hasAccess, requireAccess } from "../auth";
import { canManageAccess } from "@/lib/access";
import { logActivity } from "../services/activity";
import { DomainError, newId, transact } from "../services/core";
import { hashPassword } from "../services/credentials";
import { setSettings } from "../services/settings";
import { colorSchema, run } from "./run";

const name = z.string().trim().min(1, "El nombre es obligatorio").max(120);
const code = z.string().trim().min(1, "El código es obligatorio").transform(normalizeCode);

async function adminTx<T>(fn: (tx: Tx, userId: string) => Promise<T>) {
  const user = await requireAccess("admin");
  return transact((tx) => fn(tx, user.id));
}

async function audit(tx: Tx, userId: string, entityType: string, action: string, label: string, entityId?: string) {
  await logActivity(tx, { entityType, entityId, entityLabel: label, userId, action });
}

// ─── Usuarios ────────────────────────────────────────────────────────────────

const userSchema = z.object({
  firstName: name,
  lastName: z.string().trim().max(120),
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.email().max(254)])),
  password: z.union([z.literal(""), z.string().min(14).max(128)]).optional(),
  userRoleId: z.string().nullable().optional(),
  access: z.enum(ACCESS_LEVELS).optional(),
  capacityHours: z.coerce.number().min(0).max(80),
  color: colorSchema,
  active: z.boolean().default(true),
});

export async function saveUserAction(id: string | null, values: z.input<typeof userSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = userSchema.parse(values);
      const [existing] = id ? await tx.select().from(users).where(eq(users.id, id)) : [];
      if (id && !existing) throw new DomainError("La persona ya no existe.");
      const [actorUser] = await tx.select().from(users).where(eq(users.id, actor));
      if (!actorUser || !hasAccess(actorUser, "admin")) throw new DomainError("No tienes permiso para gestionar usuarios.");
      const actorAccess = actorUser.access;
      const [role] = data.userRoleId ? await tx.select().from(userRoles).where(eq(userRoles.id, data.userRoleId)) : [];
      if (data.userRoleId && !role) throw new DomainError("El rol de usuario no existe.");
      const access = data.access ?? role?.defaultAccess ?? "viewer";
      if ((existing && !canManageAccess(actorAccess, existing.access)) || !canManageAccess(actorAccess, access)) {
        throw new DomainError("Solo puedes modificar personas y asignar niveles de acceso inferiores al tuyo.");
      }
      const email = data.email || null;
      if (!email) throw new DomainError("El email es obligatorio.");
      const [dup] = await tx.select({ id: users.id }).from(users)
        .where(id ? and(eq(users.email, email), ne(users.id, id)) : eq(users.email, email));
      if (dup) throw new DomainError("Ya existe una persona con ese email.");
      const userId = id ?? newId();
      const { password, ...fields } = data;
      if (existing?.isDummy && (password || access === "superadmin")) {
        throw new DomainError("Las cuentas dummy no admiten contraseña ni acceso Superadmin.");
      }
      const full = { ...fields, email, name: [data.firstName, data.lastName].filter(Boolean).join(" "), access, kind: "account" as const };
      if (!password && !existing?.isDummy) {
        const [credential] = await tx.select({ userId: accountCredentials.userId }).from(accountCredentials)
          .where(eq(accountCredentials.userId, userId));
        if (!credential) throw new DomainError("Indica una contraseña de al menos 14 caracteres.");
      }
      if (id) await tx.update(users).set(full).where(eq(users.id, id));
      else await tx.insert(users).values({ id: userId, ...full });
      if (password) {
        const passwordHash = hashPassword(password);
        await tx.insert(accountCredentials).values({ userId, passwordHash })
          .onConflictDoUpdate({ target: accountCredentials.userId, set: { passwordHash } });
      }
      if (password || !data.active) await tx.delete(accountSessions).where(eq(accountSessions.userId, userId));
      await audit(tx, actor, "user", id ? "updated" : "created", full.name, userId);
    }),
  );
}

// ─── Personas asignables ─────────────────────────────────────────────────────

const personSchema = z.object({
  name,
  personRoleId: z.string().min(1, "Selecciona un rol"),
  category: z.enum(PEOPLE_CATEGORIES),
  color: colorSchema,
  active: z.boolean().default(true),
});

export async function savePersonAction(id: string | null, values: z.input<typeof personSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = personSchema.parse(values);
      const [role] = await tx.select().from(personRoles).where(eq(personRoles.id, data.personRoleId));
      if (!role) throw new DomainError("El rol de la persona ya no existe.");
      if (id) {
        const [person] = await tx.select().from(people).where(eq(people.id, id));
        if (!person) throw new DomainError("La persona ya no existe.");
        if (person.category !== data.category) {
          const [assignment] = await tx.select({ id: challenges.id }).from(challenges).where(
            sql`${challenges.diId} = ${id} OR ${challenges.dgId} = ${id} OR ${challenges.qaId} = ${id}`,
          ).limit(1);
          const [service] = await tx.select({ id: financeServices.id }).from(financeServices).where(eq(financeServices.collaboratorId, id)).limit(1);
          if (assignment || service) throw new DomainError("Quita las asignaciones de la persona antes de cambiar su categoría.");
        }
        await tx.update(people).set(data).where(eq(people.id, id));
      } else {
        const [last] = await tx.select({ s: people.sortOrder }).from(people).orderBy(desc(people.sortOrder)).limit(1);
        await tx.insert(people).values({ id: newId(), ...data, sortOrder: (last?.s ?? -1) + 1 });
      }
      await audit(tx, actor, "person", id ? "updated" : "created", data.name, id ?? undefined);
    }),
  );
}

export async function deletePersonAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(challenges).where(
        sql`${challenges.diId} = ${id} OR ${challenges.dgId} = ${id} OR ${challenges.qaId} = ${id}`,
      );
      if (n > 0) throw new DomainError(`Esta persona está asignada en ${n} challenges.`);
      const [p] = await tx.select().from(people).where(eq(people.id, id));
      await tx.delete(people).where(eq(people.id, id));
      await audit(tx, actor, "person", "deleted", p?.name ?? id, id);
    }),
  );
}

// ─── Roles ───────────────────────────────────────────────────────────────────

const configuredRole = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("user"), name, defaultAccess: z.enum(ACCESS_LEVELS) }),
  z.object({ kind: z.literal("person"), name }),
]);

export async function saveConfiguredRoleAction(id: string | null, values: z.input<typeof configuredRole>) {
  return run(() => adminTx(async (tx, actor) => {
    const data = configuredRole.parse(values);
    if (data.kind === "user") {
      const { name, defaultAccess } = data;
      const [duplicate] = await tx.select({ id: userRoles.id }).from(userRoles)
        .where(sql`lower(${userRoles.name}) = lower(${name})`);
      if (duplicate && duplicate.id !== id) throw new DomainError("Ya existe un rol de usuarios con ese nombre.");
      if (id) {
        const updated = await tx.update(userRoles).set({ name, defaultAccess }).where(eq(userRoles.id, id)).returning({ id: userRoles.id });
        if (!updated.length) throw new DomainError("El rol de usuario ya no existe.");
      } else await tx.insert(userRoles).values({ id: newId(), name, defaultAccess });
    } else {
      const { name } = data;
      const [duplicate] = await tx.select({ id: personRoles.id }).from(personRoles)
        .where(sql`lower(${personRoles.name}) = lower(${name})`);
      if (duplicate && duplicate.id !== id) throw new DomainError("Ya existe un rol de personas con ese nombre.");
      if (id) {
        const [current] = await tx.select().from(personRoles).where(eq(personRoles.id, id));
        if (!current) throw new DomainError("El rol ya no existe.");
        await tx.update(personRoles).set({ name }).where(eq(personRoles.id, id));
      } else await tx.insert(personRoles).values({ id: newId(), name });
    }
    await audit(tx, actor, data.kind === "user" ? "user_role" : "person_role", id ? "updated" : "created", data.name, id ?? undefined);
  }), { paths: ["/configuracion"] });
}

export async function deleteConfiguredRoleAction(kind: "user" | "person", id: string) {
  return run(() => adminTx(async (tx, actor) => {
    const scope = z.enum(["user", "person"]).parse(kind);
    if (scope === "user") {
      const [account] = await tx.select({ id: users.id }).from(users).where(eq(users.userRoleId, id)).limit(1);
      if (account) throw new DomainError("Reasigna a los usuarios antes de eliminar este rol.");
      const removed = await tx.delete(userRoles).where(eq(userRoles.id, id)).returning({ id: userRoles.id });
      if (!removed.length) throw new DomainError("El rol de usuario ya no existe.");
    } else {
      const [person] = await tx.select({ id: people.id }).from(people).where(eq(people.personRoleId, id)).limit(1);
      if (person) throw new DomainError("Reasigna a las personas antes de eliminar este rol.");
      const [service] = await tx.select({ id: financeServices.id }).from(financeServices).where(eq(financeServices.service, id)).limit(1);
      if (service) throw new DomainError("Este rol está en uso en Finanzas.");
      const removed = await tx.delete(personRoles).where(eq(personRoles.id, id)).returning({ id: personRoles.id });
      if (!removed.length) throw new DomainError("El rol de personas ya no existe.");
    }
    await audit(tx, actor, scope === "user" ? "user_role" : "person_role", "deleted", id, id);
  }), { paths: ["/configuracion"] });
}

type Orderable = typeof resourceTypes;

async function swapOrder(tx: Tx, table: Orderable, id: string, direction: "up" | "down") {
  const [row] = await tx.select({ id: table.id, s: table.sortOrder }).from(table).where(eq(table.id, id));
  if (!row) return;
  const [neighbor] = await tx
    .select({ id: table.id, s: table.sortOrder })
    .from(table)
    .where(direction === "up" ? lt(table.sortOrder, row.s) : gt(table.sortOrder, row.s))
    .orderBy(direction === "up" ? desc(table.sortOrder) : asc(table.sortOrder))
    .limit(1);
  if (!neighbor) return;
  await tx.update(table).set({ sortOrder: neighbor.s }).where(eq(table.id, row.id));
  await tx.update(table).set({ sortOrder: row.s }).where(eq(table.id, neighbor.id));
}

export async function moveCatalogItemAction(id: string, direction: "up" | "down") {
  return run(() =>
    adminTx(async (tx) => {
      // Normalizamos el orden antes de intercambiar para evitar empates.
      const table = resourceTypes;
      const rows = await tx.select({ id: table.id }).from(table).orderBy(asc(table.sortOrder), asc(table.name));
      for (const [i, r] of rows.entries()) await tx.update(table).set({ sortOrder: i }).where(eq(table.id, r.id));
      await swapOrder(tx, table, id, direction);
    }),
  );
}

// ─── Flujos de producción ────────────────────────────────────────────────────

const workflowSchema = z.object({
  name,
  isDefault: z.boolean().default(false),
  stages: z.array(z.object({
    steps: z.array(z.object({
      key: z.string().min(1).max(100).optional(),
      name,
      owner: z.enum(WORKFLOW_OWNERS),
      offset: z.number().int().min(0).max(366),
    })).min(1, "Cada etapa necesita al menos un paso."),
  })).optional(),
});

export async function saveWorkflowAction(id: string | null, values: z.input<typeof workflowSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const { stages, ...fields } = workflowSchema.parse(values);
      const workflowId = id ?? newId();
      const [current] = id ? await tx.select().from(workflows).where(eq(workflows.id, id)) : [];
      if (id && !current) throw new DomainError("El flujo ya no existe.");
      const existingKeys = new Set(current?.stages.flatMap(({ steps }) => steps.map(({ key }) => key)));
      const data = {
        ...fields,
        stages: stages?.map(({ steps }) => ({
          steps: steps.map((step) => ({
            ...step, key: step.key && existingKeys.delete(step.key) ? step.key : newId(),
          })),
        })),
      };
      if (data.isDefault) await tx.update(workflows).set({ isDefault: false });
      if (id) {
        await tx.update(workflows).set(data).where(eq(workflows.id, id));
      } else {
        await tx.insert(workflows).values({ id: workflowId, ...data });
      }
      await audit(tx, actor, "workflow", id ? "updated" : "created", data.name, workflowId);
      return workflowId;
    }), { paths: ["/configuracion/flujos", "/recursos", "/", "/equipo", "/vacaciones"] },
  );
}

export async function setDefaultWorkflowAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      await tx.update(workflows).set({ isDefault: false });
      await tx.update(workflows).set({ isDefault: true }).where(eq(workflows.id, id));
      const [w] = await tx.select().from(workflows).where(eq(workflows.id, id));
      await audit(tx, actor, "workflow", "updated", `${w?.name ?? id} (por defecto)`, id);
    }),
  );
}

export async function deleteWorkflowAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(resources).where(eq(resources.workflowId, id));
      if (n > 0) throw new DomainError(`No se puede eliminar: ${n} challenges usan este flujo.`);
      const [w] = await tx.select().from(workflows).where(eq(workflows.id, id));
      await tx.delete(workflows).where(eq(workflows.id, id));
      await audit(tx, actor, "workflow", "deleted", w?.name ?? id, id);
    }),
  );
}

// ─── Clientes y tipos ────────────────────────────────────────────────────────

const clientSchema = z.object({
  name,
  code,
  color: colorSchema,
  state: z.enum(ENTITY_STATES).default("active"),
});

export async function saveClientAction(id: string | null, values: z.input<typeof clientSchema>) {
  return run(async () => {
    const user = await requireAccess("manager");
    const data = clientSchema.parse(values);
    return transact(async (tx) => {
      const [dup] = await tx
        .select({ id: clients.id })
        .from(clients)
        .where(id ? and(eq(clients.code, data.code), ne(clients.id, id)) : eq(clients.code, data.code));
      if (dup) throw new DomainError(`Ya existe un cliente con el código ${data.code}.`);
      const clientId = id ?? newId();
      if (id) await tx.update(clients).set(data).where(eq(clients.id, id));
      else await tx.insert(clients).values({ id: clientId, ...data });
      await audit(tx, user.id, "client", id ? "updated" : "created", `${data.code} · ${data.name}`, clientId);
      return clientId;
    });
  });
}

export async function deleteClientAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(programs).where(eq(programs.clientId, id));
      if (n > 0) throw new DomainError(`El cliente tiene ${n} programas. Elimínalos o reasígnalos primero.`);
      const [service] = await tx.select({ id: financeServices.id }).from(financeServices).where(eq(financeServices.clientId, id)).limit(1);
      if (service) throw new DomainError("El cliente tiene servicios en Finanzas.");
      const [c] = await tx.select().from(clients).where(eq(clients.id, id));
      await tx.delete(clients).where(eq(clients.id, id));
      await audit(tx, actor, "client", "deleted", c ? `${c.code} · ${c.name}` : id, id);
    }),
  );
}

const typeSchema = z.object({
  name,
  icon: z.string().min(1),
});

export async function saveTypeAction(id: string | null, values: z.input<typeof typeSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = typeSchema.parse(values);
      if (id) {
        await tx.update(resourceTypes).set(data).where(eq(resourceTypes.id, id));
      } else {
        const base = normalizeCode(data.name).replace(/[^A-Z0-9]/g, "").slice(0, 8) || "TIPO";
        let typeCode = base;
        for (let n = 1; ; n++) {
          const candidate = n === 1 ? base : `${base}${n}`;
          const [dup] = await tx.select({ id: resourceTypes.id }).from(resourceTypes).where(eq(resourceTypes.code, candidate));
          if (!dup) { typeCode = candidate; break; }
        }
        const [last] = await tx
          .select({ s: resourceTypes.sortOrder })
          .from(resourceTypes)
          .orderBy(desc(resourceTypes.sortOrder))
          .limit(1);
        await tx.insert(resourceTypes).values({ id: newId(), ...data, code: typeCode, sortOrder: (last?.s ?? -1) + 1 });
      }
      await audit(tx, actor, "type", id ? "updated" : "created", data.name, id ?? undefined);
    }),
  );
}

export async function deleteTypeAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(resources).where(sql`(
        ${resources.typeId} = ${id} OR EXISTS (
          SELECT 1 FROM json_each(${resources.additionalTypeIds}) WHERE value = ${id}
        )
      )`);
      if (n > 0) throw new DomainError(`No se puede eliminar: ${n} challenges son de este tipo.`);
      const [t] = await tx.select().from(resourceTypes).where(eq(resourceTypes.id, id));
      await tx.delete(resourceTypes).where(eq(resourceTypes.id, id));
      await audit(tx, actor, "type", "deleted", t ? `${t.code} · ${t.name}` : id, id);
    }),
  );
}

// ─── Ajustes generales ───────────────────────────────────────────────────────

const generalSchema = z.object({
  orgName: z.string().trim().min(1).max(80),
  codeTemplate: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .refine((v) => /\{(CLIENTE|PROGRAMA|PROYECTO|TIPO|AÑO|SEQ)\}/.test(v), "La plantilla debe incluir al menos un token"),
});

export async function saveGeneralSettingsAction(values: z.input<typeof generalSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = generalSchema.parse(values);
      await setSettings(tx, data);
      await audit(tx, actor, "settings", "updated", `Plantilla ${data.codeTemplate}`);
    }),
  );
}
