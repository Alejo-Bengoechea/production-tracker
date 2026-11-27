import { addDays, isWeekend, startOfWeek } from "date-fns";
import { addDaysISO, fromISODate, toISODate, type ISODate } from "./dates";

export interface WorkloadTask {
  assigneeId: string | null;
  plannedStart: ISODate | null;
  plannedEnd: ISODate | null;
  estimatedHours: number;
}

export function weekStartOf(value: ISODate): ISODate {
  return toISODate(startOfWeek(fromISODate(value), { weekStartsOn: 1 }));
}

/** Inicio por defecto del cronograma: lunes de hace dos semanas. */
export function defaultTimelineStart(today: ISODate): ISODate {
  return weekStartOf(addDaysISO(today, -14));
}

export function nextWeeks(today: ISODate, count: number): ISODate[] {
  const first = fromISODate(weekStartOf(today));
  return Array.from({ length: count }, (_, i) => toISODate(addDays(first, i * 7)));
}

/**
 * Reparte las horas de cada tarea abierta entre los días laborables que le quedan.
 * Las tareas ya vencidas se imputan íntegras a la semana actual (trabajo acumulado).
 * Devuelve horas por usuario y semana (lunes `YYYY-MM-DD`).
 */
export function distributeWorkload(
  tasks: WorkloadTask[],
  today: ISODate,
): Map<string, Map<ISODate, number>> {
  const result = new Map<string, Map<ISODate, number>>();
  const currentWeek = weekStartOf(today);

  const add = (userId: string, week: ISODate, hours: number) => {
    if (!result.has(userId)) result.set(userId, new Map());
    const weeks = result.get(userId)!;
    weeks.set(week, (weeks.get(week) ?? 0) + hours);
  };

  for (const task of tasks) {
    if (!task.assigneeId || task.estimatedHours <= 0) continue;
    const end = task.plannedEnd ?? task.plannedStart ?? today;
    const start = task.plannedStart && task.plannedStart > today ? task.plannedStart : today;

    if (end < today) {
      add(task.assigneeId, currentWeek, task.estimatedHours);
      continue;
    }

    const days: ISODate[] = [];
    for (let d = fromISODate(start); d <= fromISODate(end); d = addDays(d, 1)) {
      if (!isWeekend(d)) days.push(toISODate(d));
    }
    if (!days.length) {
      add(task.assigneeId, weekStartOf(start), task.estimatedHours);
      continue;
    }
    const perDay = task.estimatedHours / days.length;
    for (const day of days) add(task.assigneeId, weekStartOf(day), perDay);
  }
  return result;
}

export function loadLevel(hours: number, capacity: number): "idle" | "ok" | "high" | "over" {
  if (capacity <= 0) return hours > 0 ? "over" : "idle";
  const ratio = hours / capacity;
  if (ratio === 0) return "idle";
  if (ratio <= 0.8) return "ok";
  if (ratio <= 1) return "high";
  return "over";
}
