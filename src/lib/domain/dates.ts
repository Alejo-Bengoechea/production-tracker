import {
  addDays,
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isValid,
  isWeekend,
  parseISO,
} from "date-fns";
import { es } from "date-fns/locale";

/** Fecha de calendario `YYYY-MM-DD`. */
export type ISODate = string;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value: unknown): value is ISODate {
  return typeof value === "string" && ISO_RE.test(value) && isValid(parseISO(value));
}

export function toISODate(date: Date): ISODate {
  return format(date, "yyyy-MM-dd");
}

export function fromISODate(value: ISODate): Date {
  return parseISO(value);
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

export function addDaysISO(value: ISODate, days: number): ISODate {
  return toISODate(addDays(fromISODate(value), days));
}

/** Devuelve la fecha si es laborable o el siguiente día laborable. */
export function nextWorkingDay(value: ISODate): ISODate {
  let d = fromISODate(value);
  while (isWeekend(d)) d = addDays(d, 1);
  return toISODate(d);
}

/** Suma `n` días laborables (n = 0 devuelve el propio día, ajustado a laborable). */
export function addWorkingDays(value: ISODate, n: number): ISODate {
  let d = fromISODate(nextWorkingDay(value));
  let remaining = n;
  while (remaining > 0) {
    d = addDays(d, 1);
    if (!isWeekend(d)) remaining--;
  }
  return toISODate(d);
}

/** Días laborables entre dos fechas, ambas incluidas. */
export function workingDaysBetween(start: ISODate, end: ISODate): number {
  let d = fromISODate(start);
  const last = fromISODate(end);
  let count = 0;
  while (d <= last) {
    if (!isWeekend(d)) count++;
    d = addDays(d, 1);
  }
  return count;
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return differenceInCalendarDays(fromISODate(to), fromISODate(from));
}

export function formatDate(value: ISODate | null | undefined, pattern = "d MMM"): string {
  if (!value) return "—";
  return format(fromISODate(value), pattern, { locale: es });
}

export function formatDateLong(value: ISODate | null | undefined): string {
  return formatDate(value, "d 'de' MMMM yyyy");
}

export function formatTimestamp(value: Date | number, pattern = "d MMM yyyy, HH:mm"): string {
  return format(value, pattern, { locale: es });
}

export function timeAgo(value: Date | number): string {
  return formatDistanceToNowStrict(value, { locale: es, addSuffix: true });
}

/** Texto relativo para un deadline respecto a hoy. */
export function dueLabel(due: ISODate, today: ISODate): string {
  const diff = daysBetween(today, due);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff === -1) return "Ayer";
  if (diff < 0) return `Hace ${-diff} d`;
  if (diff <= 14) return `En ${diff} d`;
  return formatDate(due);
}
