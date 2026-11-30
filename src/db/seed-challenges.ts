import type { Executor } from "./index";
import { challenges } from "./schema";

/** Filas de ejemplo del tracker (tomadas de la hoja de producción). Solo la fecha inicial es manual. */
export async function seedChallenges(db: Executor) {
  const rows = [
    { name: "Prime-Times Training A", program: "AMZL" as const, project: "SME" as const, status: "stopper" as const, startDate: "2026-04-16", releaseWeek: 28 },
    { name: "Prime-Times Training B", program: "AMZL" as const, project: "Talent Boost" as const, status: "stopper" as const, startDate: "2026-05-07", releaseWeek: 28 },
    { name: "Same Day Mobius", program: "AMZL" as const, project: "Accelerate" as const, status: "stopper" as const, startDate: "2026-09-14", releaseWeek: 38 },
    { name: "Problem Solve 1", program: "AMZL" as const, project: "PEx" as const, status: "stopper" as const, startDate: "2026-09-14", releaseWeek: 39 },
    { name: "Problem Solve 2", program: "AMZL" as const, project: "T3" as const, status: "todo" as const, startDate: null, releaseWeek: null },
    { name: "EUCF Onboarding Refresh", program: "EUCF" as const, project: "SME Gold" as const, status: "wip" as const, startDate: "2026-10-05", releaseWeek: 42 },
    { name: "EUCF Safety Update", program: "EUCF" as const, project: "SME Gold" as const, status: "todo" as const, startDate: null, releaseWeek: null },
  ];
  await db.insert(challenges).values(rows.map((r, i) => ({ id: crypto.randomUUID(), ...r, inTracker: true, sortOrder: i })));
}
