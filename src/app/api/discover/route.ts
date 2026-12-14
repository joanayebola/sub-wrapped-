import { z } from "zod";
import { inlineLogo } from "@/lib/cards/logo";
import { discoverPublication } from "@/lib/services/discover";
import { jsonError, rateLimit, readJson, sameOrigin } from "@/lib/security/request";
import { DiscoveryError } from "@/lib/substack/types";
import { track } from "@/lib/events/server";

const Body = z.object({ url: z.string().min(1).max(2048), sessionId: z.string().max(64).optional() });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request refused.", "forbidden");
  const limited = await rateLimit(req, "discover");
  if (limited) return limited;
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await readJson(req));
  } catch {
    return jsonError(400, "Paste your publication's address.", "invalid_body");
  }
  try {
    const publication = await discoverPublication(body.url);
    await track({ name: "discovery_succeeded", sessionId: body.sessionId ?? null, props: { host: publication.hostname } });
    const logoSrc = await inlineLogo(publication.logoUrl);
    return Response.json({ publication: { ...publication, logoSrc } });
  } catch (err) {
    if (err instanceof DiscoveryError) {
      await track({ name: "discovery_failed", sessionId: body.sessionId ?? null, props: { code: err.code } });
      const status = err.code === "invalid_url" || err.code === "blocked" ? 400 : err.code === "unreachable" ? 502 : 404;
      return jsonError(status, err.message, err.code);
    }
    console.error("[discover] unexpected", err instanceof Error ? err.message : "unknown");
    return jsonError(500, "Something went wrong on our side. Try again in a minute.", "internal");
  }
}
