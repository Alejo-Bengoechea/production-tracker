import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { challenges, clients, programs, resources } from "@/db/schema";

/** Challenges del catálogo que todavía no están visibles en el tracker. */
export async function listAvailableChallenges() {
  return db
    .select({ id: resources.id, name: resources.title, version: resources.version, program: programs.name, programCode: programs.code, client: clients.name, clientCode: clients.code, code: resources.code })
    .from(resources)
    .innerJoin(programs, eq(programs.id, resources.programId))
    .innerJoin(clients, eq(clients.id, programs.clientId))
    .leftJoin(challenges, and(eq(challenges.resourceId, resources.id), eq(challenges.inTracker, true)))
    .where(isNull(challenges.id))
    .orderBy(asc(resources.title), asc(resources.code));
}
