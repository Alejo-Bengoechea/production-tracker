import { addDaysISO, addWorkingDays, nextWorkingDay, type ISODate } from "./dates";

export interface StageTemplate {
  id: string;
  durationDays: number;
}

export interface PlannedStage {
  stageId: string;
  plannedStart: ISODate;
  plannedEnd: ISODate;
}

/**
 * Planifica etapas en secuencia, en días laborables, empezando en `start`.
 * Cada etapa empieza el día laborable siguiente al fin de la anterior.
 */
export function scheduleStages(start: ISODate, stages: StageTemplate[]): PlannedStage[] {
  const plan: PlannedStage[] = [];
  let cursor = nextWorkingDay(start);
  for (const stage of stages) {
    const duration = Math.max(1, stage.durationDays);
    const plannedStart = cursor;
    const plannedEnd = addWorkingDays(plannedStart, duration - 1);
    plan.push({ stageId: stage.id, plannedStart, plannedEnd });
    cursor = nextWorkingDay(addDaysISO(plannedEnd, 1));
  }
  return plan;
}

/** Reparte las horas estimadas del recurso entre etapas, en proporción a su duración. */
export function splitHours(totalHours: number, stages: StageTemplate[]): number[] {
  const totalDays = stages.reduce((sum, s) => sum + Math.max(1, s.durationDays), 0);
  if (totalDays === 0 || totalHours <= 0) return stages.map(() => 0);
  const raw = stages.map((s) => (totalHours * Math.max(1, s.durationDays)) / totalDays);
  // Redondeo a medias horas manteniendo el total.
  const rounded = raw.map((h) => Math.round(h * 2) / 2);
  const diff = Math.round((totalHours - rounded.reduce((a, b) => a + b, 0)) * 2) / 2;
  if (rounded.length > 0) rounded[rounded.length - 1] = Math.max(0, rounded[rounded.length - 1] + diff);
  return rounded;
}

/** Fecha de fin estimada si se planifica desde `start`. */
export function estimatedEnd(start: ISODate, stages: StageTemplate[]): ISODate | null {
  const plan = scheduleStages(start, stages);
  return plan.length ? plan[plan.length - 1].plannedEnd : null;
}
