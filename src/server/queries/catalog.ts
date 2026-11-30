import "server-only";
import { count, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { challenges, programs, resources, resourceTypes, users } from "@/db/schema";

/** Cuántos registros usan cada elemento de catálogo (para avisar antes de borrar). */
export async function getCatalogUsage() {
  const [byTypeRows, byWorkflow, byClient, usersByRole, byPerson] = await Promise.all([
    db.all<{ id: string; n: number }>(sql`
      SELECT ${resourceTypes.id} AS id, COUNT(DISTINCT ${resources.id}) AS n
      FROM ${resourceTypes}
      JOIN ${resources} ON ${resources.typeId} = ${resourceTypes.id} OR EXISTS (
        SELECT 1 FROM json_each(${resources.additionalTypeIds}) WHERE value = ${resourceTypes.id}
      )
      GROUP BY ${resourceTypes.id}
    `),
    db.select({ id: resources.workflowId, n: count() }).from(resources).groupBy(resources.workflowId),
    db.select({ id: programs.clientId, n: count() }).from(programs).groupBy(programs.clientId),
    db.select({ id: users.roleId, n: count() }).from(users).where(isNotNull(users.roleId)).groupBy(users.roleId),
    db.all<{ id: string; n: number }>(sql`
      SELECT id, COUNT(*) AS n FROM (
        SELECT ${challenges.diId} AS id FROM ${challenges} WHERE ${challenges.diId} IS NOT NULL
        UNION ALL SELECT ${challenges.dgId} FROM ${challenges} WHERE ${challenges.dgId} IS NOT NULL
        UNION ALL SELECT ${challenges.qaId} FROM ${challenges} WHERE ${challenges.qaId} IS NOT NULL
      ) GROUP BY id
    `),
  ]);
  const toMap = (rows: { id: string | null; n: number }[]) =>
    Object.fromEntries(rows.filter((r) => r.id).map((r) => [r.id!, Number(r.n)])) as Record<string, number>;
  const roleUsers = toMap(usersByRole);
  return {
    types: toMap(byTypeRows),
    workflows: toMap(byWorkflow),
    clients: toMap(byClient),
    people: toMap(byPerson),
    roles: Object.fromEntries(
      Object.keys(roleUsers).map((id) => [id, { users: roleUsers[id] ?? 0 }]),
    ) as Record<string, { users: number }>,
  };
}
