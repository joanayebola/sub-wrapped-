import "server-only";
import * as repo from "@/lib/db/repo";
import { normalizePublicationInput } from "@/lib/url/normalize";
import { DiscoveryError } from "@/lib/substack/types";
import { getAdapter } from "./reports";

/** Publication metadata is re-fetched after this long. */
const METADATA_TTL_MS = 12 * 60 * 60 * 1000;

export interface DiscoveredPublication {
  id: string;
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  authorName: string | null;
  baseUrl: string;
  hostname: string;
  createdAt: string | null;
  contributors: number;
}

function summary(p: repo.PublicationRow): DiscoveredPublication {
  return {
    id: p.id,
    name: p.name,
    tagline: p.tagline,
    logoUrl: p.logoUrl,
    authorName: p.authorName,
    baseUrl: p.baseUrl,
    hostname: p.hostname,
    createdAt: p.createdAt,
    contributors: p.contributors.length,
  };
}

export async function discoverPublication(input: string): Promise<DiscoveredPublication> {
  const norm = normalizePublicationInput(input);
  if (!norm.ok) throw new DiscoveryError("invalid_url", norm.error);
  const target = norm.target;

  if (target.kind !== "profile") {
    const host = new URL(target.origin).hostname;
    const cached = await repo.findPublicationByHost(host);
    if (cached && Date.now() - Date.parse(cached.metadataFetchedAt) < METADATA_TTL_MS) return summary(cached);
  }
  const info = await getAdapter().discover(target);
  const row = await repo.upsertPublication(info);
  return summary(row);
}
