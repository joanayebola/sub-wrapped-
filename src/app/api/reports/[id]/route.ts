import { deleteReport } from "@/lib/db/repo";
import { track } from "@/lib/events/server";
import { jsonError, rateLimit, sameOrigin } from "@/lib/security/request";
import { getOwnedReport } from "@/lib/services/reports";

/** Deletes the report, its metrics, slides, private imports and every share link. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const limited = await rateLimit(req, "mutate");
  if (limited) return limited;
  const { id } = await ctx.params;
  const owned = await getOwnedReport(id);
  if (!owned) return jsonError(404, "Not found.", "not_found");
  await deleteReport(id, owned.ownerId);
  await track({ name: "report_deleted", props: {} });
  return new Response(null, { status: 204 });
}
