import { checkHostname } from "@/lib/security/host";

/**
 * Turns whatever a writer pastes into a publication target. No network here:
 * the result says what to fetch next.
 */
export type UrlTarget =
  /** A *.substack.com publication (subdomain known). */
  | { kind: "substack"; subdomain: string; origin: string; postSlug?: string }
  /** A possible custom domain; must be confirmed by fetching. */
  | { kind: "custom"; origin: string; postSlug?: string }
  /** substack.com/@handle: resolve through the profile API. */
  | { kind: "profile"; handle: string };

export type NormalizeResult = { ok: true; target: UrlTarget } | { ok: false; error: string };

const RESERVED_SUBDOMAINS = new Set(["www", "open", "api", "cdn", "support", "on", "reader", "help", "blog", "status", "email", "substack"]);

export function normalizePublicationInput(raw: string): NormalizeResult {
  const input = (raw ?? "").trim();
  if (!input) return { ok: false, error: "Paste your publication's address." };
  if (input.length > 2048) return { ok: false, error: "That address is too long." };

  // "@handle" on its own
  const bareHandle = /^@([a-z0-9_]{1,64})$/i.exec(input);
  if (bareHandle) return { ok: true, target: { kind: "profile", handle: bareHandle[1].toLowerCase() } };

  let withScheme = input;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(withScheme)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(withScheme) && !/^[^:/]+:\d+/.test(withScheme)) {
      return { ok: false, error: "Only web addresses (http or https) can be used." };
    }
    withScheme = `https://${withScheme.replace(/^\/+/, "")}`;
  }

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false, error: "That doesn't look like a web address." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "Only web addresses (http or https) can be used." };
  }
  if (url.username || url.password) return { ok: false, error: "Addresses with a username or password can't be used." };
  if (url.port && url.port !== "443" && url.port !== "80") return { ok: false, error: "Addresses with a custom port can't be used." };

  const hostCheck = checkHostname(url.hostname);
  if (!hostCheck.ok) return { ok: false, error: "That address can't be used. Use your publication's public web address." };
  const host = hostCheck.host;
  const segments = url.pathname.split("/").filter(Boolean).map((s) => decodeURIComponent(s));

  // open.substack.com/pub/{name}/p/{slug}
  if (host === "open.substack.com") {
    if (segments[0] === "pub" && segments[1] && /^[a-z0-9-]{1,63}$/i.test(segments[1])) {
      const sub = segments[1].toLowerCase();
      return {
        ok: true,
        target: { kind: "substack", subdomain: sub, origin: `https://${sub}.substack.com`, postSlug: segments[2] === "p" ? cleanSlug(segments[3]) : undefined },
      };
    }
    return { ok: false, error: "That Substack link doesn't name a publication. Paste your publication's address instead." };
  }

  if (host === "substack.com" || host === "www.substack.com") {
    const first = segments[0] ?? "";
    if (first.startsWith("@") && /^@[a-z0-9_]{1,64}$/i.test(first)) {
      return { ok: true, target: { kind: "profile", handle: first.slice(1).toLowerCase() } };
    }
    if (first === "profile" && segments[1]) {
      const m = /^\d+-([a-z0-9_]{1,64})$/i.exec(segments[1]);
      if (m) return { ok: true, target: { kind: "profile", handle: m[1].toLowerCase() } };
    }
    return {
      ok: false,
      error: "That's a link to the Substack app, not a publication. Paste your publication's address, like yourname.substack.com.",
    };
  }

  if (host.endsWith(".substack.com")) {
    const labels = host.split(".");
    if (labels.length !== 3) return { ok: false, error: "That isn't a Substack publication address." };
    const sub = labels[0];
    if (RESERVED_SUBDOMAINS.has(sub) || !/^[a-z0-9-]{1,63}$/.test(sub)) {
      return { ok: false, error: "That isn't a Substack publication address." };
    }
    return { ok: true, target: { kind: "substack", subdomain: sub, origin: `https://${sub}.substack.com`, postSlug: postSlugFrom(segments) } };
  }

  // Anything else is a possible custom domain. Always use https.
  return { ok: true, target: { kind: "custom", origin: `https://${host}`, postSlug: postSlugFrom(segments) } };
}

function cleanSlug(s: string | undefined): string | undefined {
  if (!s) return undefined;
  return /^[a-z0-9-]{1,200}$/i.test(s) ? s.toLowerCase() : undefined;
}

function postSlugFrom(segments: string[]): string | undefined {
  return segments[0] === "p" ? cleanSlug(segments[1]) : undefined;
}
