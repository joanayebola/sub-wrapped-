import { describe, expect, it } from "vitest";
import { SubstackPublicAdapter, type HttpClient } from "@/lib/substack/adapter";
import { extractPreloads, parseArchiveResponse, parsePublication } from "@/lib/substack/parse";
import { DiscoveryError } from "@/lib/substack/types";
import { normalizePublicationInput } from "@/lib/url/normalize";
import { fixtureJson, readFixture } from "../helpers/fixtures";

describe("normalizePublicationInput", () => {
  const ok = (input: string) => {
    const r = normalizePublicationInput(input);
    if (!r.ok) throw new Error(r.error);
    return r.target;
  };
  it("accepts bare subdomains and adds https", () => expect(ok("simonw.substack.com")).toMatchObject({ kind: "substack", subdomain: "simonw", origin: "https://simonw.substack.com" }));
  it("upgrades http to https", () => expect(ok("http://SimonW.substack.com/")).toMatchObject({ origin: "https://simonw.substack.com" }));
  it("reads post links", () => expect(ok("https://simonw.substack.com/p/agentic-engineering-patterns?utm_source=x")).toMatchObject({ postSlug: "agentic-engineering-patterns" }));
  it("reads open.substack.com links", () => expect(ok("https://open.substack.com/pub/garymarcus/p/some-post")).toMatchObject({ kind: "substack", subdomain: "garymarcus", postSlug: "some-post" }));
  it("reads custom domains", () => expect(ok("www.lennysnewsletter.com/p/x")).toMatchObject({ kind: "custom", origin: "https://www.lennysnewsletter.com", postSlug: "x" }));
  it("reads handles in all their forms", () => {
    expect(ok("@Lenny")).toEqual({ kind: "profile", handle: "lenny" });
    expect(ok("https://substack.com/@noahpinion")).toEqual({ kind: "profile", handle: "noahpinion" });
    expect(ok("substack.com/profile/12345-someone")).toEqual({ kind: "profile", handle: "someone" });
  });
  it.each([
    ["", /Paste/],
    ["https://substack.com/home", /Substack app/],
    ["https://www.substack.com/inbox", /Substack app/],
    ["https://api.substack.com", /isn't a Substack publication/],
    ["https://a.b.substack.com", /isn't a Substack publication/],
    ["ftp://example.com", /http or https/],
    ["javascript:alert(1)", /http or https/],
    ["https://user:pw@example.com", /username or password/],
    ["https://example.com:8080", /custom port/],
    ["http://localhost:3000", /custom port|can't be used/],
    ["http://169.254.169.254/latest", /can't be used/],
    ["http://10.0.0.1", /can't be used/],
  ])("rejects %j", (input, message) => {
    const r = normalizePublicationInput(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(message);
  });
});

describe("archive parsing (real captured responses)", () => {
  it("parses the current { posts, nextCursor } shape", () => {
    const page = parseArchiveResponse(fixtureJson("simonw-archive-page1.json"), "https://simonw.substack.com");
    expect(page.posts).toHaveLength(25);
    expect(page.nextCursor).toMatch(/^[A-Za-z0-9+/=]+$/);
    const p = page.posts[0];
    expect(p).toMatchObject({ type: "newsletter", audience: "everyone" });
    expect(p.url.startsWith("https://simonw.substack.com/p/")).toBe(true);
    expect(typeof p.wordcount).toBe("number");
  });

  it("maps paid audiences and keeps Substack's full word count for paywalled posts", () => {
    const page = parseArchiveResponse(fixtureJson("slowboring-archive-page1.json"), "https://www.slowboring.com");
    const paid = page.posts.filter((p) => p.audience === "paid");
    expect(paid.length).toBeGreaterThan(0);
    // Substack's own counts pass through unchanged, including very short paid posts.
    expect(paid.map((p) => p.wordcount)).toContain(3332);
    expect(paid.map((p) => p.wordcount)).toContain(0);
    expect(page.posts.filter((p) => p.type === "podcast").map((p) => p.wordcount)).toEqual([12512, 15206]);
  });

  it("accepts the legacy bare-array shape and skips junk items without failing the page", () => {
    const raw = (fixtureJson("garymarcus-archive-page1.json") as { posts: unknown[] }).posts;
    const page = parseArchiveResponse([...raw, { nope: true }, null], "https://garymarcus.substack.com");
    expect(page.posts.length).toBe(raw.length);
    expect(page.skipped).toBe(2);
    expect(page.nextCursor).toBeNull();
  });

  it("treats counts Substack didn't report as missing, not zero", () => {
    const raw = (fixtureJson("simonw-archive-page1.json") as { posts: Array<Record<string, unknown>> }).posts[0];
    const page = parseArchiveResponse({ posts: [{ ...raw, reaction_count: undefined, comment_count: "n/a", wordcount: null }], nextCursor: null }, "https://simonw.substack.com");
    expect(page.posts[0]).toMatchObject({ reactionCount: null, commentCount: null, wordcount: null });
  });
});

describe("publication metadata", () => {
  it("reads double-encoded preloads (custom domain)", () => {
    const pre = extractPreloads(readFixture("lenny-home.html"));
    const pub = parsePublication(pre!, "https://www.lennysnewsletter.com");
    expect(pub).toMatchObject({ name: "Lenny's Newsletter", hostname: "www.lennysnewsletter.com" });
    expect(pub!.externalId).toBeTruthy();
  });
  it("reads raw-object preloads", () => {
    const pub = parsePublication(extractPreloads(readFixture("garymarcus-home.html"))!, "https://garymarcus.substack.com");
    expect(pub?.name).toBeTruthy();
    expect(pub?.brandColor === null || /^#[0-9a-f]{6}$/i.test(pub!.brandColor)).toBe(true);
  });
  it("returns null for pages without Substack preloads", () => expect(extractPreloads("<html><body>Hello</body></html>")).toBeNull());
  it("drops non-https logo URLs", () => {
    const pre = extractPreloads(readFixture("garymarcus-home.html"))!;
    const pub = (pre as { pub: Record<string, unknown> }).pub;
    const pub2 = parsePublication({ ...pre, pub: { ...pub, logo_url: "javascript:alert(1)" } }, "https://garymarcus.substack.com");
    expect(pub2?.logoUrl).toBeNull();
  });
});

describe("SubstackPublicAdapter.discover", () => {
  const client = (responses: Record<string, { status: number; text: string; url?: string } | Error>): HttpClient => ({
    async get(url) {
      const r = responses[url];
      if (!r) throw new Error(`unexpected ${url}`);
      if (r instanceof Error) throw r;
      return { status: r.status, url: r.url ?? url, headers: {}, text: r.text };
    },
  });

  it("discovers a publication from its home page", async () => {
    const a = new SubstackPublicAdapter(client({ "https://www.lennysnewsletter.com/": { status: 200, text: readFixture("lenny-home.html") } }));
    const pub = await a.discover({ kind: "custom", origin: "https://www.lennysnewsletter.com" });
    expect(pub.name).toBe("Lenny's Newsletter");
  });

  it.each([
    [404, "not_found"],
    [403, "private_publication"],
    [503, "unreachable"],
  ])("maps HTTP %i to %s", async (status, code) => {
    const a = new SubstackPublicAdapter(client({ "https://x.substack.com/": { status, text: "" } }));
    await expect(a.discover({ kind: "substack", subdomain: "x", origin: "https://x.substack.com" })).rejects.toMatchObject({ code });
  });

  it("says plainly when a custom domain isn't Substack", async () => {
    const a = new SubstackPublicAdapter(client({ "https://example.org/": { status: 200, text: "<html><title>Blog</title></html>" } }));
    const err = await a.discover({ kind: "custom", origin: "https://example.org" }).catch((e) => e);
    expect(err).toBeInstanceOf(DiscoveryError);
    expect(err.code).toBe("not_substack");
  });

  it("resolves @handles through the public profile", async () => {
    const a = new SubstackPublicAdapter(
      client({
        "https://substack.com/api/v1/user/lenny/public_profile": { status: 200, text: JSON.stringify({ primaryPublication: { subdomain: "lenny", custom_domain: "www.lennysnewsletter.com" } }) },
        "https://www.lennysnewsletter.com/": { status: 200, text: readFixture("lenny-home.html") },
      }),
    );
    expect((await a.discover({ kind: "profile", handle: "lenny" })).hostname).toBe("www.lennysnewsletter.com");
  });

  it("explains when a handle has no publication", async () => {
    const a = new SubstackPublicAdapter(client({ "https://substack.com/api/v1/user/reader/public_profile": { status: 200, text: JSON.stringify({ primaryPublication: null }) } }));
    await expect(a.discover({ kind: "profile", handle: "reader" })).rejects.toMatchObject({ code: "not_found" });
  });
});
