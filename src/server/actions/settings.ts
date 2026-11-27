"use server";

import { and, asc, count, eq, gt, lt, ne, desc } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import {
  ACCESS_LEVELS,
  clients,
  programs,
  resourceAssignments,
  resources,
  resourceStages,
  resourceTypes,
  roles,
  STATUS_CATEGORIES,
  statuses,
  users,
  workflows,
  workflowStages,
} from "@/db/schema";
import { normalizeCode } from "@/lib/domain/coding";
import { requireAccess } from "../auth";
import { logActivity } from "../services/activity";
import { DomainError, newId, transact } from "../services/core";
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
  name,
  email: z.string().trim().toLowerCase().email("Email no válido"),
  roleId: z.string().nullable().optional(),
  access: z.enum(ACCESS_LEVELS),
  capacityHours: z.coerce.number().min(0).max(80),
  color: colorSchema,
  active: z.boolean().default(true),
});

export async function saveUserAction(id: string | null, values: z.input<typeof userSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = userSchema.parse(values);
      const [dup] = await tx
        .select({ id: users.id })
        .from(users)
        .where(id ? and(eq(users.email, data.email), ne(users.id, id)) : eq(users.email, data.email));
      if (dup) throw new DomainError("Ya existe un usuario con ese email.");
      if (id && id === actor && data.access !== "admin") {
        throw new DomainError("No puedes quitarte a ti mismo el acceso de administrador.");
      }
      if (id && id === actor && !data.active) throw new DomainError("No puedes desactivar tu propio usuario.");
      const userId = id ?? newId();
      if (id) await tx.update(users).set(data).where(eq(users.id, id));
      else await tx.insert(users).values({ id: userId, ...data });
      await audit(tx, actor, "user", id ? "updated" : "created", data.name, userId);
    }),
  );
}

// ─── Roles ───────────────────────────────────────────────────────────────────

const roleSchema = z.object({
  key: z.string().trim().min(1).max(6).transform((v) => normalizeCode(v).slice(0, 6)),
  name,
  description: z.string().trim().max(300).nullable().optional(),
  color: colorSchema,
});

export async function saveRoleAction(id: string | null, values: z.input<typeof roleSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = roleSchema.parse(values);
      const [dup] = await tx
        .select({ id: roles.id })
        .from(roles)
        .where(id ? and(eq(roles.key, data.key), ne(roles.id, id)) : eq(roles.key, data.key));
      if (dup) throw new DomainError(`Ya existe un rol con la clave ${data.key}.`);
      if (id) {
        await tx.update(roles).set(data).where(eq(roles.id, id));
      } else {
        const [last] = await tx.select({ s: roles.sortOrder }).from(roles).orderBy(desc(roles.sortOrder)).limit(1);
        await tx.insert(roles).values({ id: newId(), ...data, sortOrder: (last?.s ?? -1) + 1 });
      }
      await audit(tx, actor, "role", id ? "updated" : "created", `${data.key} · ${data.name}`, id ?? undefined);
    }),
  );
}

export async function deleteRoleAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(workflowStages).where(eq(workflowStages.roleId, id));
      if (n > 0) throw new DomainError(`El rol es responsable de ${n} etapas de flujo. Reasígnalas antes de eliminarlo.`);
      const [role] = await tx.select().from(roles).where(eq(roles.id, id));
      await tx.update(users).set({ roleId: null }).where(eq(users.roleId, id));
      await tx.delete(resourceAssignments).where(eq(resourceAssignments.roleId, id));
      await tx.delete(roles).where(eq(roles.id, id));
      await audit(tx, actor, "role", "deleted", role ? `${role.key} · ${role.name}` : id, id);
    }),
  );
}

// ─── Estados ─────────────────────────────────────────────────────────────────

const statusSchema = z.object({
  name,
  color: colorSchema,
  category: z.enum(STATUS_CATEGORIES),
});

export async function saveStatusAction(id: string | null, values: z.input<typeof statusSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = statusSchema.parse(values);
      if (id) {
        await tx.update(statuses).set(data).where(eq(statuses.id, id));
      } else {
        const [last] = await tx.select({ s: statuses.sortOrder }).from(statuses).orderBy(desc(statuses.sortOrder)).limit(1);
        await tx.insert(statuses).values({ id: newId(), ...data, sortOrder: (last?.s ?? -1) + 1 });
      }
      await audit(tx, actor, "status", id ? "updated" : "created", data.name, id ?? undefined);
    }),
  );
}

export async function setDefaultStatusAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      await tx.update(statuses).set({ isDefault: false });
      await tx.update(statuses).set({ isDefault: true }).where(eq(statuses.id, id));
      const [s] = await tx.select().from(statuses).where(eq(statuses.id, id));
      await audit(tx, actor, "status", "updated", `${s?.name ?? id} (por defecto)`, id);
    }),
  );
}

export async function deleteStatusAction(id: string, replacementId: string | null) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(resources).where(eq(resources.statusId, id));
      if (n > 0) {
        if (!replacementId || replacementId === id) {
          throw new DomainError(`Hay ${n} recursos con este estado. Elige un estado de reemplazo.`);
        }
        await tx.update(resources).set({ statusId: replacementId }).where(eq(resources.statusId, id));
      }
      const [s] = await tx.select().from(statuses).where(eq(statuses.id, id));
      const [{ total }] = await tx.select({ total: count() }).from(statuses);
      if (total <= 1) throw new DomainError("Debe existir al menos un estado.");
      await tx.delete(statuses).where(eq(statuses.id, id));
      if (s?.isDefault) {
        const [first] = await tx.select().from(statuses).orderBy(asc(statuses.sortOrder)).limit(1);
        if (first) await tx.update(statuses).set({ isDefault: true }).where(eq(statuses.id, first.id));
      }
      await audit(tx, actor, "status", "deleted", s?.name ?? id, id);
    }),
  );
}

type Orderable = typeof statuses | typeof roles | typeof resourceTypes;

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

export async function moveCatalogItemAction(kind: "status" | "role" | "type", id: string, direction: "up" | "down") {
  return run(() =>
    adminTx(async (tx) => {
      // Normalizamos el orden antes de intercambiar para evitar empates.
      const table = kind === "status" ? statuses : kind === "role" ? roles : resourceTypes;
      const rows = await tx.select({ id: table.id }).from(table).orderBy(asc(table.sortOrder), asc(table.name));
      for (const [i, r] of rows.entries()) await tx.update(table).set({ sortOrder: i }).where(eq(table.id, r.id));
      await swapOrder(tx, table, id, direction);
    }),
  );
}

// ─── Flujos y etapas ─────────────────────────────────────────────────────────

const workflowSchema = z.object({
  name,
  description: z.string().trim().max(300).nullable().optional(),
});

export async function saveWorkflowAction(id: string | null, values: z.input<typeof workflowSchema>, copyFromId?: string | null) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = workflowSchema.parse(values);
      const workflowId = id ?? newId();
      if (id) {
        await tx.update(workflows).set(data).where(eq(workflows.id, id));
      } else {
        await tx.insert(workflows).values({ id: workflowId, ...data });
        if (copyFromId) {
          const source = await tx.select().from(workflowStages).where(eq(workflowStages.workflowId, copyFromId));
          if (source.length) {
            await tx.insert(workflowStages).values(
              source.map((s) => ({ ...s, id: newId(), workflowId, createdAt: new Date() })),
            );
          }
        }
      }
      await audit(tx, actor, "workflow", id ? "updated" : "created", data.name, workflowId);
      return workflowId;
    }),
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
      if (n > 0) throw new DomainError(`No se puede eliminar: ${n} recursos usan este flujo.`);
      const [w] = await tx.select().from(workflows).where(eq(workflows.id, id));
      await tx.update(resourceTypes).set({ defaultWorkflowId: null }).where(eq(resourceTypes.defaultWorkflowId, id));
      await tx.delete(workflowStages).where(eq(workflowStages.workflowId, id));
      await tx.delete(workflows).where(eq(workflows.id, id));
      await audit(tx, actor, "workflow", "deleted", w?.name ?? id, id);
    }),
  );
}

const stageSchema = z.object({
  name,
  roleId: z.string().nullable().optional(),
  durationDays: z.coerce.number().int().min(1, "Mínimo 1 día").max(120),
  color: colorSchema,
});

export async function saveStageAction(workflowId: string, id: string | null, values: z.input<typeof stageSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = stageSchema.parse(values);
      if (id) {
        await tx.update(workflowStages).set(data).where(eq(workflowStages.id, id));
      } else {
        const [last] = await tx
          .select({ s: workflowStages.sortOrder })
          .from(workflowStages)
          .where(eq(workflowStages.workflowId, workflowId))
          .orderBy(desc(workflowStages.sortOrder))
          .limit(1);
        await tx.insert(workflowStages).values({ id: newId(), workflowId, ...data, sortOrder: (last?.s ?? -1) + 1 });
      }
      const [w] = await tx.select().from(workflows).where(eq(workflows.id, workflowId));
      await audit(tx, actor, "workflow", "updated", `${w?.name ?? ""} · etapa «${data.name}»`, workflowId);
    }),
  );
}

export async function moveStageAction(id: string, direction: "up" | "down") {
  return run(() =>
    adminTx(async (tx) => {
      const [stage] = await tx.select().from(workflowStages).where(eq(workflowStages.id, id));
      if (!stage) return;
      const siblings = await tx
        .select()
        .from(workflowStages)
        .where(eq(workflowStages.workflowId, stage.workflowId))
        .orderBy(asc(workflowStages.sortOrder));
      const index = siblings.findIndex((s) => s.id === id);
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= siblings.length) return;
      [siblings[index], siblings[target]] = [siblings[target], siblings[index]];
      for (const [i, s] of siblings.entries()) {
        await tx.update(workflowStages).set({ sortOrder: i }).where(eq(workflowStages.id, s.id));
      }
    }),
  );
}

export async function deleteStageAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(resourceStages).where(eq(resourceStages.stageId, id));
      if (n > 0) throw new DomainError(`La etapa está en uso en ${n} recursos y no puede eliminarse.`);
      const [stage] = await tx.select().from(workflowStages).where(eq(workflowStages.id, id));
      await tx.delete(workflowStages).where(eq(workflowStages.id, id));
      await audit(tx, actor, "workflow", "updated", `Etapa «${stage?.name ?? id}» eliminada`, stage?.workflowId);
    }),
  );
}

// ─── Clientes y tipos ────────────────────────────────────────────────────────

const clientSchema = z.object({
  name,
  code,
  color: colorSchema,
  contact: z.string().trim().max(200).nullable().optional(),
});

export async function saveClientAction(id: string | null, values: z.input<typeof clientSchema>) {
  return run(async () => {
    const user = await requireAccess("editor");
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
      const [c] = await tx.select().from(clients).where(eq(clients.id, id));
      await tx.delete(clients).where(eq(clients.id, id));
      await audit(tx, actor, "client", "deleted", c ? `${c.code} · ${c.name}` : id, id);
    }),
  );
}

const typeSchema = z.object({
  name,
  code,
  icon: z.string().min(1),
  defaultHours: z.coerce.number().min(0).max(2000),
  defaultWorkflowId: z.string().nullable().optional(),
});

export async function saveTypeAction(id: string | null, values: z.input<typeof typeSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = typeSchema.parse(values);
      const [dup] = await tx
        .select({ id: resourceTypes.id })
        .from(resourceTypes)
        .where(id ? and(eq(resourceTypes.code, data.code), ne(resourceTypes.id, id)) : eq(resourceTypes.code, data.code));
      if (dup) throw new DomainError(`Ya existe un tipo con el código ${data.code}.`);
      if (id) {
        await tx.update(resourceTypes).set(data).where(eq(resourceTypes.id, id));
      } else {
        const [last] = await tx
          .select({ s: resourceTypes.sortOrder })
          .from(resourceTypes)
          .orderBy(desc(resourceTypes.sortOrder))
          .limit(1);
        await tx.insert(resourceTypes).values({ id: newId(), ...data, sortOrder: (last?.s ?? -1) + 1 });
      }
      await audit(tx, actor, "type", id ? "updated" : "created", `${data.code} · ${data.name}`, id ?? undefined);
    }),
  );
}

export async function deleteTypeAction(id: string) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const [{ n }] = await tx.select({ n: count() }).from(resources).where(eq(resources.typeId, id));
      if (n > 0) throw new DomainError(`No se puede eliminar: ${n} recursos son de este tipo.`);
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
  alertDays: z.coerce.number().int().min(0).max(60),
});

export async function saveGeneralSettingsAction(values: z.input<typeof generalSchema>) {
  return run(() =>
    adminTx(async (tx, actor) => {
      const data = generalSchema.parse(values);
      await setSettings(tx, data);
      await audit(tx, actor, "settings", "updated", `Plantilla ${data.codeTemplate} · alertas ${data.alertDays} días`);
    }),
  );
}
