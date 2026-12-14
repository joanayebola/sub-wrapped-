"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { UrlForm } from "@/components/landing/UrlForm";
import { btn, card, field, h1 } from "@/components/site/ui";
import { MONTH_NAMES } from "@/lib/time/zone";
import { referrer, sessionId } from "@/lib/events/client";

interface Publication {
  id: string;
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  /** Logo inlined by the server (data URL), so the browser never contacts Substack's CDN. */
  logoSrc: string | null;
  authorName: string | null;
  baseUrl: string;
  hostname: string;
  createdAt: string | null;
  contributors: number;
}

type State = { kind: "loading" } | { kind: "error"; message: string; code: string } | { kind: "found"; pub: Publication };

const ERROR_TITLES: Record<string, string> = {
  invalid_url: "That doesn't look like a web address",
  not_found: "We couldn't find that publication",
  not_substack: "That site isn't a Substack publication",
  private_publication: "That publication isn't public",
  unreachable: "We couldn't reach that site",
  blocked: "We can't fetch that address",
  unsupported: "That kind of link isn't supported",
  rate_limited: "Slow down a little",
};

export function Confirm({ firstYear }: { firstYear: number }) {
  const params = useSearchParams();
  const url = params.get("url") ?? "";
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    fetch("/api/discover", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url, sessionId: sessionId() ?? undefined }),
      signal: ctrl.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok) setState({ kind: "found", pub: data.publication });
        else setState({ kind: "error", message: data.error ?? "Something went wrong. Try again.", code: data.code ?? "internal" });
      })
      .catch((e) => {
        if (e?.name !== "AbortError") setState({ kind: "error", message: "We couldn't reach Subwrapped. Check your connection and try again.", code: "network" });
      });
    return () => ctrl.abort();
  }, [url]);

  if (!url) {
    return (
      <>
        <h1 className={h1}>Which publication?</h1>
        <div className="mt-8">
          <UrlForm autoFocus track={false} />
        </div>
      </>
    );
  }
  if (state.kind === "loading") {
    return (
      <div role="status" aria-live="polite">
        <h1 className={h1}>Looking it up…</h1>
        <p className="mt-4 text-muted">Checking {url} is a public Substack publication.</p>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div>
        <h1 className={h1}>{ERROR_TITLES[state.code] ?? "That didn't work"}</h1>
        <p role="alert" className="mt-4 text-[1.1rem]">
          {state.message}
        </p>
        <div className="mt-8">
          <UrlForm autoFocus track={false} />
        </div>
      </div>
    );
  }
  return <Found pub={state.pub} firstYear={firstYear} />;
}

type Kind = "year" | "quarter" | "month";

function Found({ pub, firstYear }: { pub: Publication; firstYear: number }) {
  const router = useRouter();
  const now = useMemo(() => new Date(), []);
  const thisYear = now.getUTCFullYear();
  const [kind, setKind] = useState<Kind>("year");
  const [year, setYear] = useState(thisYear);
  const [quarter, setQuarter] = useState(Math.floor(now.getUTCMonth() / 3) + 1);
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const detectedTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);
  const [tz, setTz] = useState(detectedTz);
  const zones = useMemo(() => {
    try {
      const all = Intl.supportedValuesOf("timeZone");
      return all.includes(detectedTz) ? all : [detectedTz, ...all];
    } catch {
      return [detectedTz, "UTC"];
    }
  }, [detectedTz]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const years = [];
  for (let y = thisYear; y >= firstYear; y--) years.push(y);
  const maxQuarter = year === thisYear ? Math.floor(now.getUTCMonth() / 3) + 1 : 4;
  const maxMonth = year === thisYear ? now.getUTCMonth() + 1 : 12;
  const q = Math.min(quarter, maxQuarter);
  const mo = Math.min(month, maxMonth);
  const periodId = kind === "year" ? String(year) : kind === "quarter" ? `${year}-Q${q}` : `${year}-${String(mo).padStart(2, "0")}`;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publicationId: pub.id, periodId, timezone: tz, ref: referrer() ?? undefined, sessionId: sessionId() ?? undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "We couldn't start. Try again.");
      router.push(`/generate/${data.jobId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't start. Try again.");
      setBusy(false);
    }
  }

  const since = pub.createdAt ? new Date(pub.createdAt).getUTCFullYear() : null;

  return (
    <div>
      <h1 className={h1}>Is this you?</h1>
      <div className={`${card} mt-6 flex items-start gap-4 p-5`}>
        {pub.logoSrc ? (
          // Data URL fetched and inlined by our server.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pub.logoSrc} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-sm border border-line object-cover" referrerPolicy="no-referrer" />
        ) : null}
        <div className="min-w-0">
          <p className="font-display text-[1.5rem] leading-tight font-extrabold break-words">{pub.name}</p>
          {pub.tagline ? <p className="mt-1 text-muted">{pub.tagline}</p> : null}
          <p className="mt-2 text-[0.95rem] text-muted">
            {[pub.authorName ? `By ${pub.authorName}` : null, pub.contributors > 1 ? `${pub.contributors} contributors` : null, since ? `On Substack since ${since}` : null, pub.hostname].filter(Boolean).join(". ")}
          </p>
        </div>
      </div>

      <fieldset className="mt-8">
        <legend className="mb-2 font-semibold">Which stretch of time?</legend>
        <div className="flex flex-wrap gap-2">
          {(["year", "quarter", "month"] as Kind[]).map((k) => (
            <label key={k} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border-2 px-4 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${kind === k ? "border-ink bg-ink text-white" : "border-line bg-surface"}`}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {k === "year" ? "A year" : k === "quarter" ? "A quarter" : "A month"}
            </label>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[0.95rem] font-semibold">Year</span>
            <select className={field} value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                  {y === thisYear ? " (so far)" : ""}
                </option>
              ))}
            </select>
          </label>
          {kind === "quarter" ? (
            <label className="block">
              <span className="mb-1 block text-[0.95rem] font-semibold">Quarter</span>
              <select className={field} value={q} onChange={(e) => setQuarter(Number(e.target.value))}>
                {[1, 2, 3, 4].filter((n) => n <= maxQuarter).map((n) => (
                  <option key={n} value={n}>
                    Q{n} ({MONTH_NAMES[(n - 1) * 3].slice(0, 3)} to {MONTH_NAMES[(n - 1) * 3 + 2].slice(0, 3)})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {kind === "month" ? (
            <label className="block">
              <span className="mb-1 block text-[0.95rem] font-semibold">Month</span>
              <select className={field} value={mo} onChange={(e) => setMonth(Number(e.target.value))}>
                {MONTH_NAMES.map((name, i) => i + 1).filter((n) => n <= maxMonth).map((n) => (
                  <option key={n} value={n}>
                    {MONTH_NAMES[n - 1]}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </fieldset>

      <label className="mt-6 block">
        <span className="mb-1 block font-semibold">Your timezone</span>
        <select className={field} value={tz} onChange={(e) => setTz(e.target.value)}>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-[0.95rem] text-muted">Used for days of the week, hours and month boundaries.</span>
      </label>

      {error ? (
        <p role="alert" className="mt-6 font-semibold text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button type="button" className={btn.primary} onClick={start} disabled={busy}>
          {busy ? "Starting…" : "Read my archive"}
        </button>
        <Link href="/" className={btn.quiet}>
          Not mine
        </Link>
      </div>
      <p className="mt-4 text-[0.95rem] text-muted">We read only what the public can already see on {pub.hostname}. Nothing is shared until you choose to.</p>
    </div>
  );
}
