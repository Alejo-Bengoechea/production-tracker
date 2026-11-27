import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { savedViews } from "@/db/schema";

export async function listSavedViews(userId: string) {
  return db
    .select()
    .from(savedViews)
    .where(eq(savedViews.userId, userId))
    .orderBy(asc(savedViews.createdAt));
}
