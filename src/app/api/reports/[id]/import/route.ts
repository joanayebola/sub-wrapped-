import { deleteImport, getFullReport, saveImport } from "@/lib/db/repo";
import { track } from "@/lib/events/server";
import { ImportError, MAX_IMPORT_BYTES, parseSubscriberCsv } from "@/lib/imports/subscriber-csv";
import { jsonError, rateLimit, sameOrigin } from "@/lib/security/request";
import { getOwnedReport, regenerateWithPrivate } from "@/lib/services/reports";

export const maxDuration = 60;

/**
 * Private analytics import. `mode=preview` parses and returns counts without
 * storing anything; `mode=apply` stores aggregates only and regenerates slides.
 * The uploaded file and e-mail addresses are never stored.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const limited = await rateLimit(req, "import");
  if (limited) return limited;
  const { id } = await ctx.params;
  const owned = await getOwnedReport(id);
  if (!owned) return jsonError(404, "Not found.", "not_found");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMPORT_BYTES + 64 * 1024) {
    return jsonError(413, "That file is larger than 15 MB.", "too_large");
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, "Upload a CSV file.", "invalid_body");
  }
  const file = form.get("file");
  const mode = form.get("mode") === "apply" ? "apply" : "preview";
  if (!(file instanceof File)) return jsonError(400, "Upload a CSV file.", "invalid_body");
  if (file.size > MAX_IMPORT_BYTES) return jsonError(413, "That file is larger than 15 MB.", "too_large");
  if (!/\.(csv|txt)$/i.test(file.name) && !/csv|text\/plain|excel/.test(file.type)) {
    return jsonError(400, "Upload the .csv file from your Substack export.", "not_csv");
  }
  let result;
  try {
    result = parseSubscriberCsv(Buffer.from(await file.arrayBuffer()), { timeZone: owned.report.timezone });
  } catch (err) {
    if (err instanceof ImportError) return jsonError(422, err.message, err.code);
    return jsonError(422, "We couldn't read that file as a CSV.", "parse_failed");
  }
  const preview = {
    subscribers: result.aggregates.total,
    paid: result.aggregates.paidActive,
    joinedByMonth: result.aggregates.joinedByMonth,
    duplicates: result.duplicateRows,
    skipped: result.skippedRows,
    warnings: result.warnings,
    columns: result.columns,
  };
  if (mode === "preview") return Response.json({ preview });

  await saveImport({ reportId: id, ownerId: owned.ownerId, fileSha256: result.fileSha256, rowCount: result.rowCount, aggregates: result.aggregates });
  await regenerateWithPrivate(owned.report, result.aggregates);
  await track({ name: "import_completed", reportId: id, props: { kind: "subscribers" } });
  return Response.json({ applied: true, preview });
}

/** Removes private analytics from the report and regenerates it from public data only. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const { id } = await ctx.params;
  const owned = await getOwnedReport(id);
  if (!owned) return jsonError(404, "Not found.", "not_found");
  await deleteImport(id, owned.ownerId);
  const fresh = await getFullReport(id);
  if (fresh) await regenerateWithPrivate(fresh, null);
  return new Response(null, { status: 204 });
}
