import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { and, eq, gt, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { connection } from "next/server";
import { db } from "@/db";
import { accountCredentials, accountSessions, users } from "@/db/schema";
import { DomainError, transact } from "./core";
import { meetsAccess } from "@/lib/access";

export const SESSION_COOKIE = "learnops_session";
export const SESSION_TTL = 60 * 60 * 24 * 7;
const validToken = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token);
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const derive = (password: string, salt: string) => scryptSync(password, salt, 64);

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${derive(password, salt).toString("hex")}`;
}

export async function authenticate(email: string, password: string) {
  const [record] = await db.select({ userId: users.id, hash: accountCredentials.passwordHash })
    .from(users).innerJoin(accountCredentials, eq(users.id, accountCredentials.userId))
    .where(and(eq(users.email, email), eq(users.kind, "account"), eq(users.active, true), eq(users.isDummy, false)));
  // Identical derivation cost even when the account cannot sign in.
  const [salt, expected] = (record?.hash ?? `${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
  const valid = timingSafeEqual(derive(password, salt), Buffer.from(expected, "hex"));
  return valid ? record?.userId ?? null : null;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(accountSessions).values({
    tokenHash: tokenHash(token), userId, expiresAt: new Date(Date.now() + SESSION_TTL * 1000),
  });
  return token;
}

export async function resolveSession(token: string) {
  if (!validToken(token)) return null;
  await connection();
  const target = alias(users, "preview_user");
  const [row] = await db.select({
    actor: users, target, previewUserId: accountSessions.previewUserId, dummyUserId: accountSessions.dummyUserId,
  }).from(accountSessions)
    .innerJoin(users, eq(users.id, accountSessions.userId))
    .leftJoin(target, and(or(eq(accountSessions.previewUserId, target.id), eq(accountSessions.dummyUserId, target.id)), eq(target.kind, "account"),
      eq(target.active, true)))
    .where(and(eq(accountSessions.tokenHash, tokenHash(token)), gt(accountSessions.expiresAt, new Date()),
      eq(users.kind, "account"), eq(users.active, true), eq(users.isDummy, false)));
  if (!row?.actor.email) return null;
  const actor = { ...row.actor, email: row.actor.email };
  const preview = row.previewUserId !== null;
  const dummy = row.dummyUserId !== null;
  if ((preview || dummy) && actor.access !== "superadmin") return null;
  const user = !preview && !dummy ? actor : row.target?.email
    && preview !== dummy && row.target.isDummy === dummy
    && (!dummy || meetsAccess("admin", row.target.access))
    ? { ...row.target, email: row.target.email } : null;
  return { actor, user, preview, dummy };
}

export async function changeSessionMode(token: string, mode: "preview" | "dummy", targetId: string | null) {
  if (!validToken(token)) throw new DomainError("Tu sesión ya no está disponible.");
  return transact(async (tx) => {
    const previousHash = tokenHash(token);
    const [session] = await tx.select({
      actorAccess: users.access, preview: accountSessions.previewUserId, dummy: accountSessions.dummyUserId, expiresAt: accountSessions.expiresAt,
    }).from(accountSessions).innerJoin(users, eq(accountSessions.userId, users.id))
      .where(and(eq(accountSessions.tokenHash, previousHash), gt(accountSessions.expiresAt, new Date()),
        eq(users.kind, "account"), eq(users.active, true), eq(users.isDummy, false)));
    if (!session || session.actorAccess !== "superadmin") throw new DomainError("Solo un superadmin puede cambiar el modo de sesión.");
    if (targetId !== null) {
      if (session.preview !== null || session.dummy !== null) {
        throw new DomainError("Regresa a tu sesión habitual antes de cambiar de usuario.");
      }
      const [target] = await tx.select({ email: users.email }).from(users)
        .where(and(eq(users.id, targetId), eq(users.kind, "account"), eq(users.active, true),
          eq(users.isDummy, mode === "dummy"), mode === "dummy" ? ne(users.access, "superadmin") : undefined));
      if (!target?.email) throw new DomainError(mode === "dummy" ? "Selecciona un usuario dummy activo." : "Selecciona una cuenta real y activa.");
    } else if (session[mode] === null) {
      throw new DomainError("No hay un cambio de sesión activo de este tipo.");
    }
    const nextToken = randomBytes(32).toString("base64url");
    await tx.update(accountSessions).set({
      tokenHash: tokenHash(nextToken), previewUserId: mode === "preview" ? targetId : null, dummyUserId: mode === "dummy" ? targetId : null,
    })
      .where(eq(accountSessions.tokenHash, previousHash));
    return { token: nextToken, expiresAt: session.expiresAt };
  });
}

export async function revokeSession(token: string) {
  await db.delete(accountSessions).where(eq(accountSessions.tokenHash, tokenHash(token)));
}
