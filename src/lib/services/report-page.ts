import "server-only";
import { notFound } from "next/navigation";
import { parsePeriodId } from "@/lib/config/period";
import { formatIsoDate } from "@/lib/format";
import { getOwnedReport } from "./reports";

/** Loads an owned report for a page, or renders the 404 page (also for "not yours"). */
export async function loadOwnedReportPage(params: Promise<{ id: string }>) {
  const { id } = await params;
  const owned = await getOwnedReport(id);
  if (!owned) notFound();
  const { report } = owned;
  const period = parsePeriodId(report.periodId);
  const title = `${report.publication.name}: ${report.periodComplete ? period.label : `${period.label} so far`}`;
  const notice = report.archiveComplete
    ? null
    : `We couldn't read all of the archive for ${period.label}, so some numbers may be low. Numbers affected say "partial" on the summary page.`;
  const through = formatIsoDate(`${report.dataThrough}T12:00:00Z`, "UTC");
  return { ...owned, period, title, notice, through };
}
