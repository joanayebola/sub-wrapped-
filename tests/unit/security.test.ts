import { MockAgent } from "undici";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkHostname } from "@/lib/security/host";
import { isPublicIp } from "@/lib/security/ip";
import { safeFetch, SafeFetchError, safeLookup, setDispatcherForTests, validateOutboundUrl, withRetry } from "@/lib/security/safe-fetch";

describe("IP classification", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.2.1", "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1",
    "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::a9fe:a9fe", "ff02::1",
  ])("blocks %s", (ip) => expect(isPublicIp(ip)).toBe(false));

  it.each(["8.8.8.8", "104.18.32.1", "151.101.1.1", "2606:4700::6810:84e5"])("allows %s", (ip) => expect(isPublicIp(ip)).toBe(true));
});

describe("hostname checks", () => {
  it.each([
    "localhost", "LOCALHOST", "foo.localhost", "metadata.google.internal", "printer.local", "intranet", "127.0.0.1", "2130706433",
    "0x7f000001", "[::1]", "169.254.169.254", "db.internal", "bad_host.com",
  ])("rejects %s", (h) => expect(checkHostname(h).ok).toBe(false));

  it.each(["simonw.substack.com", "www.lennysnewsletter.com", "example.co.uk"])("accepts %s", (h) => expect(checkHostname(h).ok).toBe(true));
});

describe("validateOutboundUrl", () => {
  const bad = [
    "file:///etc/passwd", "ftp://example.com/", "gopher://example.com", "http://user:pass@example.com/", "https://example.com:8443/",
    "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://localhost/", "http://0177.0.0.1/", "javascript:alert(1)",
  ];
  it.each(bad)("rejects %s", (u) => expect(() => validateOutboundUrl(u)).toThrow(SafeFetchError));
  it("accepts public https URLs", () => expect(validateOutboundUrl("https://simonw.substack.com/api/v1/archive").hostname).toBe("simonw.substack.com"));
});

describe("safeLookup (connect-time DNS validation)", () => {
  it("refuses a name that resolves to loopback, as a rebinding answer would", async () => {
    const err = await new Promise<NodeJS.ErrnoException | null>((resolve) => safeLookup("localhost", { all: true }, (e) => resolve(e)));
    expect(err?.code).toBe("EBLOCKEDIP");
  });
});

describe("safeFetch", () => {
  let agent: MockAgent;
  beforeEach(() => {
    agent = new MockAgent();
    agent.disableNetConnect();
    setDispatcherForTests(agent);
  });
  afterEach(async () => {
    setDispatcherForTests(null);
    await agent.close();
  });
  const pool = () => agent.get("https://pub.example.com");

  it("returns JSON bodies", async () => {
    pool().intercept({ path: "/api" }).reply(200, '{"ok":true}', { headers: { "content-type": "application/json; charset=utf-8" } });
    const res = await safeFetch("https://pub.example.com/api", { accept: "json" });
    expect(JSON.parse(res.body.toString())).toEqual({ ok: true });
  });

  it("re-validates redirects and refuses one to the cloud metadata address", async () => {
    pool().intercept({ path: "/go" }).reply(302, "", { headers: { location: "http://169.254.169.254/latest/meta-data/" } });
    await expect(safeFetch("https://pub.example.com/go", { accept: "json" })).rejects.toMatchObject({ code: "blocked_host" });
  });

  it("refuses redirects to localhost and to other schemes", async () => {
    pool().intercept({ path: "/a" }).reply(301, "", { headers: { location: "http://localhost:80/admin" } });
    await expect(safeFetch("https://pub.example.com/a", { accept: "html" })).rejects.toMatchObject({ code: "blocked_host" });
    pool().intercept({ path: "/b" }).reply(301, "", { headers: { location: "file:///etc/passwd" } });
    await expect(safeFetch("https://pub.example.com/b", { accept: "html" })).rejects.toMatchObject({ code: "bad_url" });
  });

  it("caps the number of redirects", async () => {
    pool().intercept({ path: "/loop" }).reply(302, "", { headers: { location: "/loop" } }).persist();
    await expect(safeFetch("https://pub.example.com/loop", { accept: "html", maxRedirects: 3 })).rejects.toMatchObject({ code: "too_many_redirects" });
  });

  it("applies host allowlists on every hop", async () => {
    pool().intercept({ path: "/img" }).reply(302, "", { headers: { location: "https://evil.example.net/x.png" } });
    await expect(
      safeFetch("https://pub.example.com/img", { accept: "image", allowHost: (h) => h === "pub.example.com" }),
    ).rejects.toMatchObject({ code: "blocked_host" });
  });

  it("rejects declared and streamed bodies over the size limit", async () => {
    pool().intercept({ path: "/big" }).reply(200, "x".repeat(2000), { headers: { "content-type": "text/html", "content-length": "2000" } });
    await expect(safeFetch("https://pub.example.com/big", { accept: "html", maxBytes: 1000 })).rejects.toMatchObject({ code: "too_large" });
    pool().intercept({ path: "/stream" }).reply(200, "y".repeat(5000), { headers: { "content-type": "text/html" } });
    await expect(safeFetch("https://pub.example.com/stream", { accept: "html", maxBytes: 1000 })).rejects.toMatchObject({ code: "too_large" });
  });

  it("checks the content type", async () => {
    pool().intercept({ path: "/x" }).reply(200, "<svg/>", { headers: { "content-type": "image/svg+xml" } });
    await expect(safeFetch("https://pub.example.com/x", { accept: "image" })).rejects.toMatchObject({ code: "bad_content_type" });
  });

  it("surfaces HTTP errors with Retry-After", async () => {
    pool().intercept({ path: "/busy" }).reply(429, "", { headers: { "retry-after": "2" } });
    await expect(safeFetch("https://pub.example.com/busy", { accept: "json" })).rejects.toMatchObject({ code: "http_status", status: 429, retryAfterMs: 2000 });
  });

  it("times out slow responses", async () => {
    pool().intercept({ path: "/slow" }).reply(200, "{}", { headers: { "content-type": "application/json" } }).delay(500);
    await expect(safeFetch("https://pub.example.com/slow", { accept: "json", timeoutMs: 50 })).rejects.toMatchObject({ code: "timeout" });
  });
});

describe("withRetry", () => {
  const noSleep = async () => {};
  it("retries transient failures then succeeds", async () => {
    let n = 0;
    const v = await withRetry(async () => {
      if (++n < 3) throw new SafeFetchError("http_status", "busy", 503);
      return "ok";
    }, { sleep: noSleep });
    expect(v).toBe("ok");
    expect(n).toBe(3);
  });
  it("does not retry permanent failures", async () => {
    let n = 0;
    await expect(withRetry(async () => {
      n++;
      throw new SafeFetchError("http_status", "nope", 404);
    }, { sleep: noSleep })).rejects.toBeInstanceOf(SafeFetchError);
    expect(n).toBe(1);
  });
});
