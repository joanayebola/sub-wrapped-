import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { Agent, ProxyAgent, request, type Dispatcher } from "undici";
import { checkHostname } from "./host";
import { isPublicIp } from "./ip";

/**
 * Outbound HTTP for user-supplied URLs, hardened against SSRF:
 * - http/https only, default ports only, no credentials in URLs
 * - hostname checks before lookup, resolved IPs checked at connect time (so a
 *   DNS rebinding answer that changes between check and use is still caught)
 * - redirects followed manually, each hop re-validated, capped
 * - response size cap enforced while streaming, timeouts, content-type checks
 */

export type SafeFetchErrorCode =
  | "bad_url"
  | "blocked_host"
  | "blocked_ip"
  | "timeout"
  | "too_large"
  | "bad_content_type"
  | "too_many_redirects"
  | "network"
  | "http_status";

export class SafeFetchError extends Error {
  constructor(
    public readonly code: SafeFetchErrorCode,
    message: string,
    public readonly status?: number,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "SafeFetchError";
  }
}

export type AcceptKind = "json" | "html" | "xml" | "image";

const CONTENT_TYPES: Record<AcceptKind, RegExp> = {
  json: /^application\/(json|[a-z.+-]*\+json)\b/i,
  html: /^(text\/html|application\/xhtml\+xml)\b/i,
  xml: /^(application|text)\/(rss\+xml|atom\+xml|xml)\b/i,
  image: /^image\/(png|jpeg|jpg|webp|gif)\b/i,
};

export interface SafeFetchOptions {
  accept: AcceptKind;
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  /** Optional allowlist applied to every hop (used for image CDNs). */
  allowHost?: (host: string) => boolean;
  /** Treat 4xx/5xx as data rather than throwing (status is returned). */
  allowErrorStatus?: boolean;
  headers?: Record<string, string>;
}

export interface SafeResponse {
  status: number;
  url: string;
  headers: Record<string, string>;
  contentType: string;
  body: Buffer;
}

export const USER_AGENT = `SubwrappedBot/1.0 (+${process.env.APP_URL ?? "https://subwrapped.app"}/faq)`;

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/** DNS lookup that refuses to hand non-public addresses to the socket. */
export function safeLookup(hostname: string, options: { all?: boolean; family?: number } | number, cb: LookupCallback) {
  const opts = typeof options === "number" ? { family: options } : (options ?? {});
  dnsLookup(hostname, { all: true, family: opts.family ?? 0 }, (err, addresses) => {
    if (err) return cb(err, opts.all ? [] : "", undefined);
    const list = addresses as LookupAddress[];
    if (!list.length || list.some((a) => !isPublicIp(a.address))) {
      const e = new Error(`Blocked address for ${hostname}`) as NodeJS.ErrnoException;
      e.code = "EBLOCKEDIP";
      return cb(e, opts.all ? [] : "", undefined);
    }
    if (opts.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}

let directAgent: Agent | null = null;
let proxyAgent: ProxyAgent | null = null;
let testDispatcher: Dispatcher | null = null;

/** Tests only: route requests through a mock dispatcher (for example undici's MockAgent). */
export function setDispatcherForTests(d: Dispatcher | null) {
  testDispatcher = d;
}

function dispatcher(): Dispatcher {
  if (testDispatcher) return testDispatcher;
  const proxy = process.env.OUTBOUND_PROXY_URL;
  if (proxy) {
    // The proxy resolves DNS, so our connect-time IP check can't run. Only
    // allowed in production when the operator confirms the proxy enforces it.
    if (process.env.NODE_ENV === "production" && process.env.OUTBOUND_PROXY_ENFORCES_EGRESS !== "true") {
      throw new SafeFetchError("blocked_host", "Outbound proxy is not allowed without egress enforcement");
    }
    proxyAgent ??= new ProxyAgent({ uri: proxy, connections: 32 });
    return proxyAgent;
  }
  directAgent ??= new Agent({
    connect: { lookup: safeLookup as never, timeout: 5_000 },
    connections: 32,
    headersTimeout: 10_000,
    bodyTimeout: 10_000,
  });
  return directAgent;
}

/** Validates a URL for outbound use and returns the parsed form. */
export function validateOutboundUrl(raw: string | URL): URL {
  let url: URL;
  try {
    url = typeof raw === "string" ? new URL(raw) : new URL(raw.toString());
  } catch {
    throw new SafeFetchError("bad_url", "Invalid URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SafeFetchError("bad_url", "Only http and https are allowed");
  if (url.username || url.password) throw new SafeFetchError("bad_url", "Credentials in URLs are not allowed");
  if (url.port && !((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80"))) {
    throw new SafeFetchError("bad_url", "Non-standard ports are not allowed");
  }
  const host = checkHostname(url.hostname);
  if (!host.ok) throw new SafeFetchError("blocked_host", `Blocked host: ${host.reason}`);
  return url;
}

// Per-host concurrency limit within this server instance.
const MAX_PER_HOST = 4;
const active = new Map<string, number>();
const waiters = new Map<string, Array<() => void>>();

async function acquire(host: string) {
  while ((active.get(host) ?? 0) >= MAX_PER_HOST) {
    await new Promise<void>((resolve) => {
      const q = waiters.get(host) ?? [];
      q.push(resolve);
      waiters.set(host, q);
    });
  }
  active.set(host, (active.get(host) ?? 0) + 1);
}

function release(host: string) {
  active.set(host, Math.max(0, (active.get(host) ?? 1) - 1));
  const q = waiters.get(host);
  const next = q?.shift();
  if (next) next();
}

export function parseRetryAfter(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const secs = Number(value);
  if (Number.isFinite(secs)) return Math.min(60_000, Math.max(0, secs * 1000));
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.min(60_000, Math.max(0, date - Date.now())) : undefined;
}

export async function safeFetch(input: string | URL, opts: SafeFetchOptions): Promise<SafeResponse> {
  const maxBytes = opts.maxBytes ?? 5 * 1024 * 1024;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const maxRedirects = opts.maxRedirects ?? 5;
  let url = validateOutboundUrl(input);

  for (let hop = 0; ; hop++) {
    if (opts.allowHost && !opts.allowHost(url.hostname)) throw new SafeFetchError("blocked_host", "Host not allowed for this request");
    const host = url.hostname;
    await acquire(host);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Dispatcher.ResponseData;
    try {
      try {
        res = await request(url, {
          method: "GET",
          dispatcher: dispatcher(),
          signal: controller.signal,
          headers: {
            "user-agent": USER_AGENT,
            accept:
              opts.accept === "json"
                ? "application/json"
                : opts.accept === "image"
                  ? "image/png,image/jpeg,image/webp,image/gif"
                  : opts.accept === "xml"
                    ? "application/rss+xml,application/xml"
                    : "text/html,application/xhtml+xml",
            "accept-encoding": "identity",
            ...opts.headers,
          },
        });
      } catch (err) {
        const e = err as NodeJS.ErrnoException & { cause?: NodeJS.ErrnoException };
        if (controller.signal.aborted) throw new SafeFetchError("timeout", "Request timed out");
        if (e.code === "EBLOCKEDIP" || e.cause?.code === "EBLOCKEDIP") throw new SafeFetchError("blocked_ip", "Host resolves to a non-public address");
        throw new SafeFetchError("network", "Network error");
      }

      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) {
        if (v !== undefined) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
      }

      if (res.statusCode >= 300 && res.statusCode < 400 && headers.location) {
        await res.body.dump().catch(() => {});
        if (hop >= maxRedirects) throw new SafeFetchError("too_many_redirects", "Too many redirects");
        url = validateOutboundUrl(new URL(headers.location, url));
        continue;
      }

      if (res.statusCode >= 400 && !opts.allowErrorStatus) {
        await res.body.dump().catch(() => {});
        throw new SafeFetchError("http_status", `HTTP ${res.statusCode}`, res.statusCode, parseRetryAfter(headers["retry-after"]));
      }

      const declared = Number(headers["content-length"]);
      if (Number.isFinite(declared) && declared > maxBytes) {
        await res.body.dump().catch(() => {});
        throw new SafeFetchError("too_large", "Response too large");
      }

      const contentType = headers["content-type"] ?? "";
      if (res.statusCode < 400 && !CONTENT_TYPES[opts.accept].test(contentType)) {
        await res.body.dump().catch(() => {});
        throw new SafeFetchError("bad_content_type", `Unexpected content type ${contentType.slice(0, 60)}`, res.statusCode);
      }

      const chunks: Buffer[] = [];
      let size = 0;
      try {
        for await (const chunk of res.body) {
          size += chunk.length;
          if (size > maxBytes) {
            controller.abort();
            throw new SafeFetchError("too_large", "Response too large");
          }
          chunks.push(chunk as Buffer);
        }
      } catch (err) {
        if (err instanceof SafeFetchError) throw err;
        if (controller.signal.aborted) throw new SafeFetchError("timeout", "Request timed out");
        throw new SafeFetchError("network", "Network error while reading response");
      }

      return { status: res.statusCode, url: url.toString(), headers, contentType, body: Buffer.concat(chunks) };
    } finally {
      clearTimeout(timer);
      release(host);
    }
  }
}

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Give up instead of waiting longer than this (keeps requests within serverless limits). */
  maxDelayMs?: number;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Retries transient failures (timeouts, network errors, 429, 5xx) with exponential backoff and jitter. */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 3;
  const base = opts.baseDelayMs ?? 500;
  const sleep = opts.sleep ?? defaultSleep;
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      const e = err as SafeFetchError;
      const transient =
        e instanceof SafeFetchError &&
        (e.code === "timeout" || e.code === "network" || (e.code === "http_status" && (e.status === 429 || (e.status ?? 0) >= 500)));
      if (!transient || attempt >= retries) throw err;
      const backoff = base * 2 ** attempt;
      const delay = Math.max(e.retryAfterMs ?? 0, backoff + Math.floor(Math.random() * base));
      if (opts.maxDelayMs !== undefined && delay > opts.maxDelayMs) throw err;
      attempt++;
      await sleep(delay);
    }
  }
}
