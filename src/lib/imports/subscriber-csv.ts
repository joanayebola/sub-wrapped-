import { createHash } from "node:crypto";
import Papa from "papaparse";
import type { SubscriberAggregates } from "@/lib/analytics/private-metrics";
import { localParts } from "@/lib/time/zone";

export const MAX_IMPORT_BYTES = 15 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 750_000;

export class ImportError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ImportError";
  }
}

export interface ImportResult {
  aggregates: SubscriberAggregates;
  rowCount: number;
  duplicateRows: number;
  skippedRows: number;
  columns: string[];
  fileSha256: string;
  warnings: string[];
}

const TRUE = new Set(["true", "t", "1", "yes", "y"]);
const FALSE = new Set(["false", "f", "0", "no", "n", ""]);

function normHeader(h: string): string {
  return h
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

/** Neutralises spreadsheet formula prefixes in any text we echo back (column names in the preview). */
export function neutraliseCell(value: string): string {
  const v = value.slice(0, 80);
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

function parseBool(v: string | undefined): boolean | null {
  if (v === undefined) return null;
  const s = v.trim().toLowerCase();
  if (TRUE.has(s)) return true;
  if (FALSE.has(s)) return false;
  return null;
}

/**
 * Parses a Substack subscriber export (the "email list" CSV) into aggregate
 * counts. Required columns: `email`, `created_at`. Optional: `active_subscription`,
 * `email_disabled`, and a plan column (`type`, `plan` or `subscription_type`).
 * E-mail addresses are hashed only to drop duplicate rows and never leave this function.
 */
export function parseSubscriberCsv(content: string | Buffer, opts: { timeZone: string; now?: Date }): ImportResult {
  const buf = typeof content === "string" ? Buffer.from(content, "utf8") : content;
  if (buf.length === 0) throw new ImportError("That file is empty.", "empty");
  if (buf.length > MAX_IMPORT_BYTES) throw new ImportError("That file is larger than 15 MB. Export again without extra columns, or contact us.", "too_large");
  const head = buf.subarray(0, 4096).toString("utf8");
  if (/\u0000/.test(head) || head.startsWith("PK")) throw new ImportError("That isn't a CSV file. Upload the .csv from your Substack subscriber export (unzip it first if needed).", "not_csv");

  const text = buf.toString("utf8");
  const fileSha256 = createHash("sha256").update(buf).digest("hex");
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: normHeader,
    preview: MAX_IMPORT_ROWS + 1,
  });
  const columns = (parsed.meta.fields ?? []).filter(Boolean);
  if (columns.includes("post_id")) {
    throw new ImportError("That looks like posts.csv. Subwrapped already reads your posts publicly; upload the subscriber list instead.", "wrong_file");
  }
  const missing = ["email", "created_at"].filter((c) => !columns.includes(c));
  if (missing.length) {
    throw new ImportError(`This doesn't look like a Substack subscriber export: it has no ${missing.join(" or ")} column.`, "missing_columns");
  }
  if (parsed.data.length > MAX_IMPORT_ROWS) throw new ImportError("That file has more rows than we can process.", "too_many_rows");

  const planColumn = ["type", "plan", "subscription_type"].find((c) => columns.includes(c)) ?? null;
  const hasActive = columns.includes("active_subscription");
  const hasDisabled = columns.includes("email_disabled");

  const seen = new Set<string>();
  const joinedByMonth: Record<string, number> = {};
  const planCounts: Record<string, number> = {};
  let total = 0;
  let paidActive = 0;
  let emailDisabled = 0;
  let undated = 0;
  let duplicates = 0;
  let skipped = 0;
  const nowMs = (opts.now ?? new Date()).getTime();

  for (const row of parsed.data) {
    const email = (row.email ?? "").trim().toLowerCase();
    if (!email || !email.includes("@") || email.length > 320) {
      skipped++;
      continue;
    }
    if (email.endsWith("@deletion-request.substack.com")) {
      skipped++;
      continue;
    }
    const key = createHash("sha256").update(email).digest("base64");
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    total++;

    if (hasActive && parseBool(row.active_subscription) === true) paidActive++;
    if (hasDisabled && parseBool(row.email_disabled) === true) emailDisabled++;
    if (planColumn) {
      const plan = (row[planColumn] ?? "").trim().toLowerCase();
      const k = ["free", "paid", "comp", "gift", "founding"].includes(plan) ? plan : plan ? "other" : "unknown";
      planCounts[k] = (planCounts[k] ?? 0) + 1;
    }
    const created = Date.parse((row.created_at ?? "").trim());
    if (!Number.isFinite(created) || created > nowMs + 86_400_000 || created < Date.UTC(2017, 0, 1)) {
      undated++;
      continue;
    }
    const lp = localParts(new Date(created), opts.timeZone);
    const k = `${lp.year}-${String(lp.month).padStart(2, "0")}`;
    joinedByMonth[k] = (joinedByMonth[k] ?? 0) + 1;
  }
  seen.clear();

  if (total === 0) throw new ImportError("We couldn't find any subscribers in that file.", "no_rows");
  const warnings: string[] = [];
  if (parsed.errors.length) warnings.push(`${parsed.errors.length} malformed line${parsed.errors.length === 1 ? " was" : "s were"} skipped.`);
  if (undated) warnings.push(`${undated} subscriber${undated === 1 ? "" : "s"} had no usable sign-up date.`);
  if (!hasActive) warnings.push("No active_subscription column, so paid subscribers can't be counted.");

  return {
    aggregates: {
      total,
      paidActive: hasActive ? paidActive : null,
      emailDisabled: hasDisabled ? emailDisabled : null,
      joinedByMonth,
      undatedRows: undated,
      planCounts: planColumn ? planCounts : null,
      importedAt: new Date(nowMs).toISOString(),
    },
    rowCount: parsed.data.length,
    duplicateRows: duplicates,
    skippedRows: skipped,
    columns: columns.map(neutraliseCell),
    fileSha256,
    warnings,
  };
}
