import { parseRetryAfter, SafeFetchError, safeFetch, withRetry } from "@/lib/security/safe-fetch";
import type { UrlTarget } from "@/lib/url/normalize";
import { RawProfileSchema } from "./schemas";
import { extractPreloads, parseArchiveResponse, parsePublication } from "./parse";
import { ArchiveError, DiscoveryError, type ArchivePage, type PublicationInfo } from "./types";

/**
 * A source adapter turns a URL target into a publication, and walks its
 * archive. If Substack changes its public endpoints, a new adapter can be
 * added without touching metrics, slides or storage.
 */
export interface SourceAdapter {
  readonly id: string;
  discover(target: UrlTarget): Promise<PublicationInfo>;
  fetchArchivePage(baseUrl: string, cursor: string | null): Promise<ArchivePage>;
}

/** Minimal HTTP surface the adapter needs; injected so tests run on fixtures. */
export interface HttpClient {
  get(url: string, accept: "json" | "html"): Promise<{ status: number; url: string; headers: Record<string, string>; text: string }>;
}

export const safeHttpClient: HttpClient = {
  async get(url, accept) {
    // 429 and 5xx are raised inside the retry loop so they are retried with
    // backoff (honouring Retry-After). Long waits are left to the job's own backoff.
    const res = await withRetry(
      async () => {
        const r = await safeFetch(url, { accept, maxBytes: accept === "html" ? 4 * 1024 * 1024 : 3 * 1024 * 1024, allowErrorStatus: true });
        if (r.status === 429 || r.status >= 500) throw new SafeFetchError("http_status", `HTTP ${r.status}`, r.status, parseRetryAfter(r.headers["retry-after"]));
        return r;
      },
      { retries: 2, maxDelayMs: 4000 },
    );
    return { status: res.status, url: res.url, headers: res.headers, text: res.body.toString("utf8") };
  },
};

export const ARCHIVE_PAGE_SIZE = 25;

export class SubstackPublicAdapter implements SourceAdapter {
  readonly id = "substack-public-v1";

  constructor(private readonly http: HttpClient = safeHttpClient) {}

  async discover(target: UrlTarget): Promise<PublicationInfo> {
    let origin: string;
    if (target.kind === "profile") {
      origin = await this.resolveProfile(target.handle);
    } else {
      origin = target.origin;
    }

    let page: Awaited<ReturnType<HttpClient["get"]>>;
    try {
      page = await this.http.get(`${origin}/`, "html");
    } catch (err) {
      throw this.discoveryErrorFrom(err);
    }
    if (page.status === 404 || page.status === 410) throw new DiscoveryError("not_found", "We couldn't find a publication at that address.");
    if (page.status === 401 || page.status === 403) {
      throw new DiscoveryError("private_publication", "This publication isn't public, so Subwrapped can't read its archive.");
    }
    if (page.status >= 400) throw new DiscoveryError("unreachable", "That site didn't respond properly. Try again in a minute.");

    const preloads = extractPreloads(page.text);
    if (!preloads) {
      throw new DiscoveryError(
        "not_substack",
        target.kind === "custom"
          ? "That site doesn't look like a Substack publication. If it moved to Substack recently, try its substack.com address."
          : "We couldn't find a Substack publication at that address.",
      );
    }
    const finalOrigin = new URL(page.url).origin;
    const pub = parsePublication(preloads, finalOrigin);
    if (!pub) throw new DiscoveryError("unsupported", "We found the site but couldn't read its publication details.");
    // Substack serves a generic page for unknown subdomains; a real publication has a name and id.
    if (!pub.externalId || !pub.name) throw new DiscoveryError("not_found", "We couldn't find a publication at that address.");
    return pub;
  }

  private async resolveProfile(handle: string): Promise<string> {
    let res: Awaited<ReturnType<HttpClient["get"]>>;
    try {
      res = await this.http.get(`https://substack.com/api/v1/user/${encodeURIComponent(handle)}/public_profile`, "json");
    } catch (err) {
      throw this.discoveryErrorFrom(err);
    }
    if (res.status === 404) throw new DiscoveryError("not_found", `We couldn't find a Substack profile called @${handle}.`);
    if (res.status >= 400) throw new DiscoveryError("unreachable", "Substack didn't respond properly. Try again in a minute.");
    let json: unknown;
    try {
      json = JSON.parse(res.text);
    } catch {
      throw new DiscoveryError("unsupported", "Substack returned an unexpected response.");
    }
    const profile = RawProfileSchema.safeParse(json);
    const primary = profile.success ? profile.data.primaryPublication : null;
    if (!primary) throw new DiscoveryError("not_found", `@${handle} doesn't have a publication of their own yet.`);
    if (primary.custom_domain) return `https://${primary.custom_domain}`;
    if (primary.subdomain && /^[a-z0-9-]{1,63}$/.test(primary.subdomain)) return `https://${primary.subdomain}.substack.com`;
    throw new DiscoveryError("not_found", `@${handle} doesn't have a publication of their own yet.`);
  }

  private discoveryErrorFrom(err: unknown): DiscoveryError {
    if (err instanceof DiscoveryError) return err;
    if (err instanceof SafeFetchError) {
      if (err.code === "blocked_host" || err.code === "blocked_ip" || err.code === "bad_url") {
        return new DiscoveryError("blocked", "That address can't be used. Use your publication's public web address.");
      }
      if (err.code === "bad_content_type") return new DiscoveryError("not_substack", "That address doesn't serve a web page we can read.");
      if (err.code === "too_large") return new DiscoveryError("unsupported", "That page is larger than a Substack publication page.");
      if (err.code === "network") return new DiscoveryError("not_found", "We couldn't reach that address. Check the spelling.");
    }
    return new DiscoveryError("unreachable", "We couldn't reach that address. Try again in a minute.");
  }

  async fetchArchivePage(baseUrl: string, cursor: string | null): Promise<ArchivePage> {
    const url = `${baseUrl}/api/v1/archive?sort=new&limit=${ARCHIVE_PAGE_SIZE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    let res: Awaited<ReturnType<HttpClient["get"]>>;
    try {
      res = await this.http.get(url, "json");
    } catch (err) {
      const transient = err instanceof SafeFetchError && ["timeout", "network", "http_status"].includes(err.code);
      throw new ArchiveError("Couldn't load part of the archive.", transient, err instanceof SafeFetchError ? `fetch_${err.code}${err.status ? `_${err.status}` : ""}` : "fetch_unknown");
    }
    if (res.status === 401 || res.status === 403) throw new ArchiveError("The archive isn't publicly readable.", false, `http_${res.status}`);
    if (res.status >= 400) throw new ArchiveError(`Archive request failed (${res.status}).`, res.status >= 500 || res.status === 429, `http_${res.status}`);
    let json: unknown;
    try {
      json = JSON.parse(res.text);
    } catch {
      throw new ArchiveError("The archive returned an unexpected response.", true, "invalid_json");
    }
    let parsed;
    try {
      parsed = parseArchiveResponse(json, baseUrl);
    } catch {
      throw new ArchiveError("Substack's archive format has changed; this publication can't be read right now.", false, "unknown_shape");
    }
    if (parsed.legacyShape) {
      // Legacy array responses have no cursor; we cannot page further safely.
      // A short page is the end; a full page means older posts exist that we can't reach.
      return { posts: parsed.posts, nextCursor: null, rawCount: parsed.rawCount, skipped: parsed.skipped, endOfArchive: parsed.rawCount < ARCHIVE_PAGE_SIZE };
    }
    return {
      posts: parsed.posts,
      nextCursor: parsed.nextCursor,
      rawCount: parsed.rawCount,
      skipped: parsed.skipped,
      endOfArchive: parsed.nextCursor === null,
    };
  }
}
