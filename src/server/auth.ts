import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { AccessLevel, User } from "@/db/schema";
import { meetsAccess } from "@/lib/access";
import { resolveSession, SESSION_COOKIE } from "./services/credentials";
import { DomainError } from "./services/core";

export const getSession = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? await resolveSession(token) : null;
});

export const getCurrentUser = cache(async (): Promise<User & { email: string; readOnly: boolean; dummySession: boolean }> => {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.user) redirect("/simulacion");
  return { ...session.user, readOnly: session.preview, dummySession: session.dummy };
});

export function hasAccess(user: Pick<User, "access" | "kind" | "active">, level: AccessLevel) {
  return user.kind === "account" && user.active && meetsAccess(user.access, level);
}

export function canWrite(user: Parameters<typeof hasAccess>[0] & { readOnly: boolean }, level: AccessLevel) {
  return !user.readOnly && hasAccess(user, level);
}

export async function assertWritableSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.preview) throw new DomainError("La simulación es de solo lectura.");
  if (!session.user) throw new DomainError("La sesión activa ya no está disponible.");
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
