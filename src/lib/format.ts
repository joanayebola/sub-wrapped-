/** Number and date formatting shared by slides, pages and cards. Locale: en-GB dates, comma thousands. */

const intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function formatInt(n: number): string {
  return intFmt.format(Math.round(n));
}

/** Full number below a million, "1.2 million" above. */
export function formatCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) {
    const v = n / 1_000_000;
    return `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} million`;
  }
  return formatInt(n);
}

/** Short form for tight layouts: 1.2M, 482K, 9,412. */
export function formatShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${Math.round(n / 100_000) / 10}M`.replace(".0M", "M");
  if (Math.abs(n) >= 100_000) return `${Math.round(n / 1000)}K`;
  return formatInt(n);
}

export function formatPct(ratio: number): string {
  const pct = ratio * 100;
  if (pct > 0 && pct < 1) return "less than 1%";
  return `${Math.round(pct)}%`;
}

export function pluralize(n: number, word: string, plural = `${word}s`): string {
  return `${formatInt(n)} ${n === 1 ? word : plural}`;
}

export function dayToDate(day: number): Date {
  return new Date(day * 86_400_000);
}

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function formatDay(day: number, withYear = false): string {
  return (withYear ? dayMonthYear : dayMonth).format(dayToDate(day));
}

export function formatWeekRange(startDay: number, endDay: number): string {
  return `from the week of ${formatDay(startDay)} to the week ending ${formatDay(endDay)}`;
}

/** "38 hours", "2 days and 3 hours", "45 minutes". */
export function formatDuration(minutes: number): string {
  if (minutes < 90) return pluralize(Math.round(minutes), "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 72) return pluralize(hours, "hour");
  const days = Math.floor(hours / 24);
  const rem = hours % 24;
  return rem ? `${pluralize(days, "day")} and ${pluralize(rem, "hour")}` : pluralize(days, "day");
}

export function formatIsoDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone }).format(new Date(iso));
}
