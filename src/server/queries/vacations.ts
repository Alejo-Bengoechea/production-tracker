import "server-only";
import { asc } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { vacations } from "@/db/schema";
import { challengeAssignees, isInProduction } from "@/lib/domain/challenge-state";
import { formatDate } from "@/lib/domain/dates";
import { vacationOverlap, VACATION_STATUS_META } from "@/lib/domain/vacations";
import { getLookups } from "./lookups";
import { getProductionSnapshot } from "./resources";

export const getVacationOverview = cache(async () => {
  const [entries, { rows }, lookups] = await Promise.all([
    db.select().from(vacations).orderBy(asc(vacations.start), asc(vacations.end)),
    getProductionSnapshot(),
    getLookups(),
  ]);
  const names = new Map([...lookups.users, ...lookups.people].map((person) => [person.id, person.name]));
  const vacationByOwner = new Map<string, typeof entries>();
  for (const vacation of entries) {
    if (vacation.status === "rejected") continue;
    const key = vacation.userId ? `user:${vacation.userId}` : `person:${vacation.personId}`;
    const ownerVacations = vacationByOwner.get(key) ?? [];
    ownerVacations.push(vacation);
    vacationByOwner.set(key, ownerVacations);
  }
  const byResource: Record<string, string[]> = {};
  const byVacation: Record<string, { id: string; label: string }[]> = {};
  for (const production of rows) {
    if (!isInProduction(production.productionStatus)) continue;
    const seen = new Set<string>();
    function check(ownerKey: string, start: string | null, end: string | null) {
      if (!start || !end) return;
      for (const vacation of vacationByOwner.get(ownerKey) ?? []) {
        const dates = vacationOverlap(start, end, vacation.start, vacation.end);
        if (!dates || seen.has(vacation.id)) continue;
        seen.add(vacation.id);
        const name = names.get(vacation.userId ?? vacation.personId ?? "") ?? "Persona asignada";
        (byResource[production.id] ??= []).push(`${name} · ${VACATION_STATUS_META[vacation.status].label} · ${formatDate(dates.start)}–${formatDate(dates.end)}`);
        (byVacation[vacation.id] ??= []).push({ id: production.id, label: `${production.code} · ${production.title}` });
      }
    }
    const { users, people } = challengeAssignees(production.production, production.assignments);
    for (const id of users) check(`user:${id}`, production.startDate, production.dueDate);
    for (const id of people) check(`person:${id}`, production.startDate, production.dueDate);
  }
  return {
    entries: entries.map((entry) => ({
      id: entry.id, userId: entry.userId, personId: entry.personId, start: entry.start, end: entry.end, status: entry.status,
      name: names.get(entry.userId ?? entry.personId ?? "") ?? "Persona asignada",
      conflicts: byVacation[entry.id] ?? [],
    })),
    byResource,
  };
});

export type VacationEntry = Awaited<ReturnType<typeof getVacationOverview>>["entries"][number];
