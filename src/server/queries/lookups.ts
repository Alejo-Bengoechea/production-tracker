import "server-only";
import { asc } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  clients,
  programs,
  projects,
  resourceTypes,
  roles,
  statuses,
  users,
  workflows,
  workflowStages,
} from "@/db/schema";

/** Catálogos pequeños que necesitan casi todas las vistas (selectores, etiquetas, colores). */
export const getLookups = cache(async () => {
  const [
    statusRows,
    roleRows,
    userRows,
    clientRows,
    programRows,
    projectRows,
    typeRows,
    workflowRows,
    stageRows,
  ] = await Promise.all([
    db.select().from(statuses).orderBy(asc(statuses.sortOrder)),
    db.select().from(roles).orderBy(asc(roles.sortOrder), asc(roles.name)),
    db.select().from(users).orderBy(asc(users.name)),
    db.select().from(clients).orderBy(asc(clients.name)),
    db.select().from(programs).orderBy(asc(programs.name)),
    db.select().from(projects).orderBy(asc(projects.code)),
    db.select().from(resourceTypes).orderBy(asc(resourceTypes.sortOrder), asc(resourceTypes.name)),
    db.select().from(workflows).orderBy(asc(workflows.name)),
    db.select().from(workflowStages).orderBy(asc(workflowStages.sortOrder)),
  ]);

  return {
    statuses: statusRows,
    roles: roleRows,
    users: userRows,
    clients: clientRows,
    programs: programRows,
    projects: projectRows,
    types: typeRows,
    workflows: workflowRows.map((w) => ({
      ...w,
      stages: stageRows.filter((s) => s.workflowId === w.id),
    })),
  };
});

export type Lookups = Awaited<ReturnType<typeof getLookups>>;
