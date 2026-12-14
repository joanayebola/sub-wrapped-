import { revokeShareLink } from "@/lib/db/repo";
import { track } from "@/lib/events/server";
import { currentOwnerId } from "@/lib/security/owner";
import { jsonError, rateLimit, sameOrigin } from "@/lib/security/request";
import { UuidSchema } from "@/lib/services/reports";

/** Revokes a public link. The frozen payload is wiped; the URL starts returning 404 immediately. */
export async function DELETE(req: Request, ctx: { params: Promise<{ shareId: string }> }) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const limited = await rateLimit(req, "mutate");
  if (limited) return limited;
  const { shareId } = await ctx.params;
  if (!UuidSchema.safeParse(shareId).success) return jsonError(404, "Not found.", "not_found");
  const ownerId = await currentOwnerId();
  if (!ownerId) return jsonError(404, "Not found.", "not_found");
  const ok = await revokeShareLink(shareId, ownerId);
  if (!ok) return jsonError(404, "Not found.", "not_found");
  await track({ name: "share_link_revoked", props: {} });
  return new Response(null, { status: 204 });
}
