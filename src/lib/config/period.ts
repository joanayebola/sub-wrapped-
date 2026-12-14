import { z } from "zod";
import { dayNumber, localParts, type LocalParts } from "@/lib/time/zone";

/**
 * Reporting periods. Nothing in the app hardcodes a year: every report is
 * generated for a period id ("2026", "2026-Q3", "2026-11") interpreted in the
 * writer's timezone.
 */
export const PeriodIdSchema = z.string().regex(/^\d{4}(-Q[1-4]|-(0[1-9]|1[0-2]))?$/, "Invalid reporting period");

export type PeriodKind = "year" | "quarter" | "month";

export interface ReportingPeriod {
  id: string;
  kind: PeriodKind;
  /** "2026", "Q3 2026", "November 2026" */
  label: string;
  /** "year", "quarter", "month": used in copy ("your year in writing") */
  noun: string;
  year: number;
  /** First local calendar month in the period (1 to 12). */
  startMonth: number;
  /** Number of months covered. */
  months: number;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function parsePeriodId(id: string): ReportingPeriod {
  const ok = PeriodIdSchema.safeParse(id);
  if (!ok.success) throw new Error(`Invalid reporting period: ${id}`);
  const year = Number(id.slice(0, 4));
  if (id.length === 4) {
    return { id, kind: "year", label: String(year), noun: "year", year, startMonth: 1, months: 12 };
  }
  if (id.includes("-Q")) {
    const q = Number(id.slice(6));
    return { id, kind: "quarter", label: `Q${q} ${year}`, noun: "quarter", year, startMonth: (q - 1) * 3 + 1, months: 3 };
  }
  const m = Number(id.slice(5));
  return { id, kind: "month", label: `${MONTHS[m - 1]} ${year}`, noun: "month", year, startMonth: m, months: 1 };
}

/** Index of a local date within the period's months, or -1 when outside. */
export function monthIndexInPeriod(period: ReportingPeriod, parts: Pick<LocalParts, "year" | "month">): number {
  if (parts.year !== period.year) return -1;
  const idx = parts.month - period.startMonth;
  return idx >= 0 && idx < period.months ? idx : -1;
}

export function isInPeriod(period: ReportingPeriod, iso: string, timeZone: string): boolean {
  return monthIndexInPeriod(period, localParts(iso, timeZone)) >= 0;
}

/** First and last local day numbers (inclusive) of the period. */
export function periodDayRange(period: ReportingPeriod): { first: number; last: number } {
  const first = dayNumber(period.year, period.startMonth, 1);
  const endMonth = period.startMonth + period.months; // exclusive, may be 13
  const endYear = period.year + (endMonth > 12 ? 1 : 0);
  const last = dayNumber(endYear, ((endMonth - 1) % 12) + 1, 1) - 1;
  return { first, last };
}

/**
 * A UTC instant safely before the period's local start in any timezone
 * (local offsets span −12 h to +14 h). Archive pagination stops once posts are
 * older than this; exact filtering then happens in the writer's timezone.
 */
export function periodFetchFloor(period: ReportingPeriod): Date {
  return new Date(Date.UTC(period.year, period.startMonth - 1, 1) - 15 * 3_600_000);
}

export interface PeriodProgress {
  /** True when the period has ended in the writer's timezone. */
  complete: boolean;
  /** Days of the period elapsed so far (inclusive of today), capped at its length. */
  elapsedDays: number;
  totalDays: number;
  /** Local day number the data runs through. */
  throughDay: number;
}

export function periodProgress(period: ReportingPeriod, now: Date, timeZone: string): PeriodProgress {
  const { first, last } = periodDayRange(period);
  const n = localParts(now, timeZone);
  const today = dayNumber(n.year, n.month, n.day);
  const totalDays = last - first + 1;
  const throughDay = Math.min(today, last);
  return {
    complete: today > last,
    elapsedDays: Math.max(0, Math.min(totalDays, throughDay - first + 1)),
    totalDays,
    throughDay,
  };
}

export function defaultPeriodId(now: Date, configured?: string): string {
  if (configured && PeriodIdSchema.safeParse(configured).success) return configured;
  return String(now.getUTCFullYear());
}

/** Years offered in the period picker, newest first. */
export function selectableYears(now: Date, firstYear: number): string[] {
  const out: string[] = [];
  for (let y = now.getUTCFullYear(); y >= firstYear; y--) out.push(String(y));
  return out;
}
