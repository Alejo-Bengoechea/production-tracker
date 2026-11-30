import { addDays, getISOWeek, getISOWeekYear, isWeekend, startOfISOWeek } from "date-fns";
import type { ChallengeStatus } from "@/db/schema";
import type { Owner, WorkflowStep } from "./workflow-definition";
import { addWorkingDays, daysBetween, fromISODate, toISODate, workingDaysBetween, type ISODate } from "./dates";

export interface MilestoneDate {
  key: string;
  date: ISODate | null;
  /** true si la fecha se ajustó a mano (las siguientes se recalculan desde ella). */
  manual: boolean;
}

/** Calcula todas las fechas: la inicial la pone el usuario y cada hito suma su desfase laborable. */
export function computeMilestones(steps: WorkflowStep[], startDate: ISODate | null, overrides: Record<string, string> = {}): MilestoneDate[] {
  const out: MilestoneDate[] = [];
  let prev: ISODate | null = startDate;
  for (const [i, m] of steps.entries()) {
    if (i === 0) {
      out.push({ key: m.key, date: startDate, manual: false });
      continue;
    }
    const manual = overrides[m.key];
    const auto = prev ? (m.offset > 0 ? addWorkingDays(prev, m.offset) : prev) : null;
    const date = manual && prev ? manual : auto;
    out.push({ key: m.key, date, manual: !!manual && !!prev });
    prev = date;
  }
  return out;
}

export function isoWeek(date: ISODate | null): { week: number; year: number } | null {
  if (!date) return null;
  const d = fromISODate(date);
  return { week: getISOWeek(d), year: getISOWeekYear(d) };
}

function releaseFriday(year: number, week: number): ISODate {
  const firstIsoMonday = startOfISOWeek(fromISODate(`${year}-01-04`));
  return toISODate(addDays(firstIsoMonday, (week - 1) * 7 + 4));
}

/** Días laborables transcurridos después de la fecha prevista. */
function workingDaysLate(planned: ISODate, actual: ISODate): number {
  if (actual <= planned) return 0;
  let cursor = addDays(fromISODate(planned), 1);
  const end = fromISODate(actual);
  let count = 0;
  while (cursor <= end) {
    if (!isWeekend(cursor)) count++;
    cursor = addDays(cursor, 1);
  }
  return count;
}

export type DelayOwner = Owner | "mixed";

export type ChallengeTiming =
  | { kind: "not_applicable" }
  | { kind: "missing_plan" }
  | { kind: "on_time"; publishDate: ISODate; targetDate: ISODate }
  | { kind: "late"; publishDate: ISODate; targetDate: ISODate; days: number; owner: DelayOwner }
  | { kind: "done"; completedAt: ISODate | null; productionDays: number | null };

/**
 * Resumen temporal del popup del tracker.
 * - WIP compara Ready to publish con el viernes de la semana objetivo.
 * - El origen del retraso se deduce de los ajustes manuales que desplazan hitos.
 * - DONE mide los días laborables reales entre el Storyboard y el cierre.
 */
export function getChallengeTiming(input: {
  steps: WorkflowStep[];
  status: ChallengeStatus;
  startDate: ISODate | null;
  completedAt: ISODate | null;
  releaseWeek: number | null;
  overrides: Record<string, string>;
}): ChallengeTiming {
  if (input.status === "done") {
    return {
      kind: "done",
      completedAt: input.completedAt,
      productionDays:
        input.startDate && input.completedAt && input.completedAt >= input.startDate
          ? workingDaysBetween(input.startDate, input.completedAt)
          : null,
    };
  }
  if (input.status !== "wip") return { kind: "not_applicable" };

  const dates = computeMilestones(input.steps, input.startDate, input.overrides);
  const publishDate = dates.at(-1)?.date ?? null;
  if (!publishDate || !input.releaseWeek) return { kind: "missing_plan" };

  const publishYear = isoWeek(publishDate)?.year ?? Number(publishDate.slice(0, 4));
  const targetDate = [publishYear - 1, publishYear, publishYear + 1]
    .map((year) => releaseFriday(year, input.releaseWeek!))
    .sort((a, b) => Math.abs(daysBetween(a, publishDate)) - Math.abs(daysBetween(b, publishDate)))[0];
  const delayDays = workingDaysLate(targetDate, publishDate);
  if (delayDays === 0) return { kind: "on_time", publishDate, targetDate };

  const delayedBy: Record<Owner, number> = { AMZ: 0, NTX: 0 };
  let previous = input.startDate;
  for (const [index, milestone] of input.steps.entries()) {
    if (index === 0 || !previous) continue;
    const automatic = milestone.offset > 0 ? addWorkingDays(previous, milestone.offset) : previous;
    const manual = input.overrides[milestone.key];
    const actual = manual ?? automatic;
    if (manual) delayedBy[milestone.owner] += workingDaysLate(automatic, actual);
    previous = actual;
  }

  let owner: DelayOwner;
  if (delayedBy.AMZ > 0 && delayedBy.NTX > 0) owner = "mixed";
  else if (delayedBy.NTX > 0) owner = "NTX";
  else owner = "AMZ"; // Sin ajustes posteriores: la fecha inicial de Storyboard determina el retraso.
  return { kind: "late", publishDate, targetDate, days: delayDays, owner };
}

export const CHALLENGE_STATUS_META: Record<ChallengeStatus, { label: string; className: string }> = {
  backlog: { label: "Backlog", className: "bg-muted text-muted-foreground" },
  todo: { label: "Por hacer", className: "bg-secondary text-secondary-foreground" },
  wip: { label: "En proceso", className: "bg-primary/10 text-primary" },
  done: { label: "Finalizado", className: "bg-success/15 text-foreground" },
  stopper: { label: "Bloqueado", className: "bg-danger/10 text-danger" },
};
