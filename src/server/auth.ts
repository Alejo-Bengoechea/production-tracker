import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { users, type AccessLevel, type User } from "@/db/schema";
import { DomainError } from "./services/core";

/**
 * Identidad local: el usuario activo se guarda en una cookie y se elige desde la barra lateral.
 * Todo el acceso pasa por `getCurrentUser()`, de modo que sustituirlo por SSO/OIDC antes de
 * desplegar no afecta al resto de la aplicación.
 */
export const USER_COOKIE = "learnops_uid";

const RANK: Record<AccessLevel, number> = { viewer: 0, editor: 1, admin: 2 };

export const getCurrentUser = cache(async (): Promise<User> => {
  const uid = (await cookies()).get(USER_COOKIE)?.value;
  if (uid) {
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, uid), eq(users.active, true)));
    if (user) return user;
  }
  const [fallback] = await db
    .select()
    .from(users)
    .where(eq(users.active, true))
    .orderBy(sql`case ${users.access} when 'admin' then 0 when 'editor' then 1 else 2 end`, asc(users.createdAt))
    .limit(1);
  if (!fallback) throw new Error("No hay usuarios activos. Ejecuta `npm run db:seed`.");
  return fallback;
});

export function hasAccess(user: Pick<User, "access">, level: AccessLevel) {
  return RANK[user.access] >= RANK[level];
}

export async function requireAccess(level: AccessLevel): Promise<User> {
  const user = await getCurrentUser();
  if (!hasAccess(user, level)) {
    throw new DomainError(
      level === "admin"
        ? "Solo los administradores pueden modificar la configuración."
        : "Tu usuario tiene acceso de solo lectura.",
    );
  }
  return user;
}
