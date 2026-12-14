import { isIpLiteral, isPublicIp } from "./ip";

/**
 * Hostname-level checks applied before any DNS lookup. Resolved addresses are
 * checked again at connect time (see safe-fetch.ts).
 */

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".intranet",
  ".lan",
  ".home",
  ".corp",
  ".private",
  ".arpa",
  ".onion",
  ".test",
  ".invalid",
  ".example",
];

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata",
  "metadata.google.internal",
  "metadata.azure.com",
  "instance-data",
  "instance-data.ec2.internal",
]);

export type HostCheck = { ok: true; host: string } | { ok: false; reason: string };

export function checkHostname(rawHost: string): HostCheck {
  let host = rawHost.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return { ok: false, reason: "empty host" };
  if (host.length > 253) return { ok: false, reason: "host too long" };
  if (isIpLiteral(host)) {
    // Literal IPs are never Substack publications; reject even public ones to
    // keep the surface small and avoid encoding tricks (decimal, octal, hex).
    return { ok: false, reason: isPublicIp(host) ? "IP addresses are not accepted" : "private address" };
  }
  // Integer / hex / octal shorthand forms that some resolvers accept as IPv4.
  if (/^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}$/i.test(host)) {
    return { ok: false, reason: "numeric host" };
  }
  if (BLOCKED_HOSTS.has(host)) return { ok: false, reason: "blocked host" };
  if (BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return { ok: false, reason: "blocked host" };
  if (!host.includes(".")) return { ok: false, reason: "host must be a public domain" };
  // Punycode is fine; anything else outside LDH is not.
  if (!/^[a-z0-9.-]+$/.test(host)) return { ok: false, reason: "invalid characters in host" };
  if (host.split(".").some((label) => !label || label.length > 63 || label.startsWith("-") || label.endsWith("-"))) {
    return { ok: false, reason: "invalid host" };
  }
  host = host.replace(/\.+/g, ".");
  return { ok: true, host };
}
