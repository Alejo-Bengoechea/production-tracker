import type { Executor } from "@/db";
import { activities } from "@/db/schema";
import { newId } from "./core";

export interface ActivityEntry {
  resourceId?: string | null;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  userId: string | null;
  action: string;
  field?: string | null;
  fromValue?: string | null;
  toValue?: string | null;
  createdAt?: Date;
}

export async function logActivity(ex: Executor, entries: ActivityEntry | ActivityEntry[]) {
  const list = Array.isArray(entries) ? entries : [entries];
  if (!list.length) return;
  await ex.insert(activities).values(
    list.map((e) => ({
      id: newId(),
      resourceId: e.resourceId ?? null,
      entityType: e.entityType,
      entityId: e.entityId ?? e.resourceId ?? null,
      entityLabel: e.entityLabel ?? null,
      userId: e.userId,
      action: e.action,
      field: e.field ?? null,
      fromValue: e.fromValue ?? null,
      toValue: e.toValue ?? null,
      ...(e.createdAt ? { createdAt: e.createdAt } : {}),
    })),
  );
}
