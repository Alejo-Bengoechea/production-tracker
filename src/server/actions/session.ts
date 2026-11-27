"use server";

import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { savedViews, users } from "@/db/schema";
import { getCurrentUser, USER_COOKIE } from "../auth";
import { DomainError, newId } from "../services/core";
import { run } from "./run";

export async function switchUserAction(userId: string) {
  return run(async () => {
    const [user] = await db.select().from(users).where(and(eq(users.id, userId), eq(users.active, true)));
    if (!user) throw new DomainError("Usuario no disponible.");
    (await cookies()).set(USER_COOKIE, user.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return user.name;
  });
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
