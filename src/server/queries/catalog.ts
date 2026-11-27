import "server-only";
import { count, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { programs, resources, users, workflowStages } from "@/db/schema";

/** Cuántos registros usan cada elemento de catálogo (para avisar antes de borrar). */
export async function getCatalogUsage() {
  const [byStatus, byType, byWorkflow, byClient, usersByRole, stagesByRole] = await Promise.all([
    db.select({ id: resources.statusId, n: count() }).from(resources).groupBy(resources.statusId),
    db.select({ id: resources.typeId, n: count() }).from(resources).groupBy(resources.typeId),
    db.select({ id: resources.workflowId, n: count() }).from(resources).groupBy(resources.workflowId),
    db.select({ id: programs.clientId, n: count() }).from(programs).groupBy(programs.clientId),
    db.select({ id: users.roleId, n: count() }).from(users).where(isNotNull(users.roleId)).groupBy(users.roleId),
    db.select({ id: workflowStages.roleId, n: count() }).from(workflowStages).where(isNotNull(workflowStages.roleId)).groupBy(workflowStages.roleId),
  ]);
  const toMap = (rows: { id: string | null; n: number }[]) =>
    Object.fromEntries(rows.filter((r) => r.id).map((r) => [r.id!, Number(r.n)])) as Record<string, number>;
  const roleUsers = toMap(usersByRole);
  const roleStages = toMap(stagesByRole);
  const roleIds = new Set([...Object.keys(roleUsers), ...Object.keys(roleStages)]);
  return {
    statuses: toMap(byStatus),
    types: toMap(byType),
    workflows: toMap(byWorkflow),
    clients: toMap(byClient),
    roles: Object.fromEntries(
      [...roleIds].map((id) => [id, { users: roleUsers[id] ?? 0, stages: roleStages[id] ?? 0 }]),
    ) as Record<string, { users: number; stages: number }>,
  };
}
