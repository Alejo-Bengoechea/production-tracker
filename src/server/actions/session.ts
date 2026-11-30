"use server";

import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { savedViews } from "@/db/schema";
import { getCurrentUser, getSession } from "../auth";
import { newId } from "../services/core";
import { idSchema, run } from "./run";
import { redirect } from "next/navigation";
import { authenticate, changeSessionMode, createSession, revokeSession, SESSION_COOKIE, SESSION_TTL } from "../services/credentials";

async function replaceSessionCookie(token: string, expires: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires,
  });
}

async function startAlternativeSession(mode: "preview" | "dummy", targetId: string) {
  return run(async () => {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) redirect("/login");
    const next = await changeSessionMode(token, mode, idSchema.parse(targetId));
    await replaceSessionCookie(next.token, next.expiresAt);
    redirect("/");
  });
}

export async function startUserPreviewAction(targetId: string) {
  return startAlternativeSession("preview", targetId);
}

export async function startDummySessionAction(targetId: string) {
  return startAlternativeSession("dummy", targetId);
}

async function stopAlternativeSession(mode: "preview" | "dummy") {
  const session = await getSession();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session || !token) redirect("/login");
  if (!session[mode]) redirect("/");
  const next = await changeSessionMode(token, mode, null);
  await replaceSessionCookie(next.token, next.expiresAt);
  redirect("/");
}

export async function stopUserPreviewAction() {
  return stopAlternativeSession("preview");
}

export async function stopDummySessionAction() {
  return stopAlternativeSession("dummy");
}

const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

export async function signInAction(_previous: string | null, form: FormData): Promise<string | null> {
  const session = await getSession();
  if (session?.preview || session?.dummy) return "Regresa a tu sesión habitual antes de iniciar otra sesión.";
  const parsed = loginSchema.safeParse({
    email: String(form.get("email") ?? "").trim().toLowerCase(),
    password: form.get("password"),
  });
  if (!parsed.success) return "Credenciales no válidas.";
  const userId = await authenticate(parsed.data.email, parsed.data.password);
  if (!userId) return "Credenciales no válidas.";
  const cookieStore = await cookies();
  const previous = cookieStore.get(SESSION_COOKIE)?.value;
  if (previous) await revokeSession(previous);
  cookieStore.delete("learnops_uid");
  cookieStore.set(SESSION_COOKIE, await createSession(userId), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_TTL,
  });
  redirect("/");
}

export async function signOutAction() {
  if ((await getSession())?.preview) redirect("/");
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) await revokeSession(token);
  cookieStore.delete(SESSION_COOKIE);
  redirect("/login");
}

export async function saveViewAction(name: string, query: string) {
  return run(async () => {
    const user = await getCurrentUser();
    const parsed = z
      .object({ name: z.string().trim().min(1, "Pon un nombre a la vista").max(60), query: z.string().max(2000) })
      .parse({ name, query });
    await db.insert(savedViews).values({ id: newId(), userId: user.id, ...parsed });
  });
}

export async function deleteViewAction(id: string) {
  return run(async () => {
    const user = await getCurrentUser();
    await db.delete(savedViews).where(and(eq(savedViews.id, id), eq(savedViews.userId, user.id)));
  });
}
