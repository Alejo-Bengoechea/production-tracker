import "server-only";
import { asc } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { clients, people, personRoles, programs, projects, resourceTypes, roles, userRoles, users, workflows } from "@/db/schema";

/** Catálogos pequeños que necesitan casi todas las vistas (selectores, etiquetas, colores). */
export const getLookups = cache(async () => {
  const [roleRows, userRoleRows, personRoleRows, userRows, peopleRows, clientRows, programRows, projectRows, typeRows, workflowRows] =
    await Promise.all([
      db.select().from(roles).orderBy(asc(roles.sortOrder), asc(roles.name)),
      db.select().from(userRoles).orderBy(asc(userRoles.name)),
      db.select().from(personRoles).orderBy(asc(personRoles.name)),
      db.select().from(users).orderBy(asc(users.name)),
      db.select().from(people).orderBy(asc(people.sortOrder), asc(people.name)),
      db.select().from(clients).orderBy(asc(clients.name)),
      db.select().from(programs).orderBy(asc(programs.clientId), asc(programs.sortOrder), asc(programs.name)),
      db.select().from(projects).orderBy(asc(projects.code)),
      db.select().from(resourceTypes).orderBy(asc(resourceTypes.sortOrder), asc(resourceTypes.name)),
      db.select().from(workflows).orderBy(asc(workflows.name)),
    ]);

  return {
    roles: roleRows,
    userRoles: userRoleRows,
    personRoles: personRoleRows,
    users: userRows,
    people: peopleRows,
    clients: clientRows,
    programs: programRows,
    projects: projectRows,
    types: typeRows,
    workflows: workflowRows,
  };
});

export type Lookups = Awaited<ReturnType<typeof getLookups>>;
