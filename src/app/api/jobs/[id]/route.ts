import { getOwnedJob } from "@/lib/services/reports";
import { jsonError } from "@/lib/security/request";
import { publicJobView } from "@/lib/jobs/view";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const owned = await getOwnedJob(id);
  if (!owned) return jsonError(404, "We couldn't find that generation. It may belong to another browser.", "not_found");
  return Response.json({ job: publicJobView(owned.job) }, { headers: { "cache-control": "no-store" } });
}
