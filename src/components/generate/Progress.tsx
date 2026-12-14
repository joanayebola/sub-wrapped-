"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { btn, h1 } from "@/components/site/ui";
import { parsePeriodId } from "@/lib/config/period";
import { formatInt, pluralize } from "@/lib/format";
import type { JobView } from "@/lib/jobs/view";

type Load = { kind: "loading" } | { kind: "missing" } | { kind: "job"; job: JobView } | { kind: "offline"; job: JobView | null };

/**
 * Drives the generation forward while open (each POST is one bounded unit of
 * server work) and shows the real stage and counts from the job record. The
 * job lives in the database, so a refresh or a closed tab picks up where it
 * left off; a server-side sweeper also advances abandoned jobs.
 */
export function Progress({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [state, setState] = useState<Load>({ kind: "loading" });
  const stopped = useRef(false);

  useEffect(() => {
    stopped.current = false;
    let failures = 0;
    let last: JobView | null = null;
    type Polled = JobView & { busy?: boolean };

    async function call(method: "GET" | "POST"): Promise<Polled | "missing" | "slow"> {
      const res = await fetch(method === "GET" ? `/api/jobs/${jobId}` : `/api/jobs/${jobId}/advance`, { method, cache: "no-store" });
      if (res.status === 404) return "missing" as const;
      if (res.status === 429) return "slow" as const;
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { job: JobView; busy?: boolean };
      return { ...data.job, busy: !!data.busy };
    }

    async function loop() {
      let method: "GET" | "POST" = "GET";
      while (!stopped.current) {
        try {
          const r = await call(method);
          if (r === "missing") {
            setState({ kind: "missing" });
            return;
          }
          if (r === "slow") {
            await wait(4000);
            continue;
          }
          failures = 0;
          last = r;
          setState({ kind: "job", job: r });
          if (r.status !== "queued" && r.status !== "running") {
            if ((r.status === "complete" || r.status === "partial") && r.reportId) {
              router.replace(`/wrapped/${r.reportId}`);
            }
            return;
          }
          method = "POST";
          // Back off while another worker holds the job, or while Substack is being retried.
          if (r.retrying) await wait(2500);
          else if (r.busy) await wait(1500);
        } catch {
          failures++;
          setState({ kind: "offline", job: last });
          await wait(Math.min(15000, 1000 * 2 ** failures));
        }
      }
    }
    loop();
    return () => {
      stopped.current = true;
    };
  }, [jobId, router]);

  if (state.kind === "loading") {
    return (
      <div role="status">
        <h1 className={h1}>Getting started…</h1>
      </div>
    );
  }
  if (state.kind === "missing") {
    return (
      <div>
        <h1 className={h1}>We can&apos;t find that</h1>
        <p className="mt-4">This generation doesn&apos;t exist, or it was started in a different browser. Reports belong to the browser that made them.</p>
        <Link href="/" className={`${btn.primary} mt-8`}>
          Start again
        </Link>
      </div>
    );
  }
  const job = state.job;
  if (!job) {
    return (
      <div role="status">
        <h1 className={h1}>Reconnecting…</h1>
        <p className="mt-4 text-muted">We lost touch with the server. We&apos;ll keep trying.</p>
      </div>
    );
  }
  const period = parsePeriodId(job.periodId);

  if (job.status === "failed") {
    return (
      <div>
        <h1 className={h1}>That didn&apos;t work</h1>
        <p role="alert" className="mt-4 text-[1.1rem]">
          {job.error}
        </p>
        <p className="mt-2 text-muted">Nothing was made up to fill the gap, so there&apos;s no report for this run.</p>
        <Retry job={job} />
      </div>
    );
  }
  if (job.status === "empty") {
    return (
      <div>
        <h1 className={h1}>Nothing published in {period.label}</h1>
        <p className="mt-4 text-[1.1rem]">
          We read the archive{job.postsSeen ? ` (${pluralize(job.postsSeen, "post")} in total)` : ""} and found no public posts in {period.label}. Threads and notes don&apos;t count.
        </p>
        <Link href="/" className={`${btn.primary} mt-8`}>
          Try another period
        </Link>
      </div>
    );
  }
  if (job.status === "complete" || job.status === "partial") {
    return (
      <div role="status">
        <h1 className={h1}>Done. Opening your Wrapped…</h1>
      </div>
    );
  }

  const fetching = job.stage === "fetching_archive";
  const pct = Math.round(job.coverage * 100);
  return (
    <div>
      <h1 className={h1}>{fetching ? "Reading your archive" : "Working out your story"}</h1>
      <p className="mt-3 text-muted">{period.label}. You can leave this page; it carries on, and you can come back to this address.</p>

      <ol className="mt-8 grid gap-4" aria-live="polite">
        <Step state={fetching ? "active" : "done"} title={job.usedCache ? "Archive (recently read, reused)" : "Reading the archive, newest first"}>
          {job.pagesFetched > 0 || job.postsSeen > 0 ? (
            <>
              {pluralize(job.pagesFetched, "page")} read, {formatInt(job.postsSeen)} posts seen
              {job.oldestSeenAt ? `, back to ${new Date(job.oldestSeenAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: job.timezone })}` : ""}.
            </>
          ) : (
            "Waiting for the first page."
          )}
          {fetching ? (
            <span className="mt-3 block">
              <span className="block h-3 w-full border-2 border-ink bg-surface" role="progressbar" aria-label={`Share of ${period.label} covered so far`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <span className="block h-full bg-ink" style={{ width: `${pct}%` }} />
              </span>
              <span className="mt-1 block text-[0.9rem] text-muted">{pct}% of {period.label} covered, based on the dates we&apos;ve reached.</span>
            </span>
          ) : null}
        </Step>
        <Step state={fetching ? "waiting" : "active"} title="Counting, comparing and writing your slides" />
      </ol>

      {state.kind === "offline" ? (
        <p role="status" className="mt-6 font-semibold">
          Connection hiccup. Retrying…
        </p>
      ) : job.retrying ? (
        <p role="status" className="mt-6 font-semibold">
          Substack was slow to answer. Trying that page again.
        </p>
      ) : null}
    </div>
  );
}

function Step({ state, title, children }: { state: "done" | "active" | "waiting"; title: string; children?: React.ReactNode }) {
  return (
    <li className={`flex gap-3 ${state === "waiting" ? "text-muted" : ""}`}>
      <span aria-hidden="true" className={`mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center border-2 ${state === "waiting" ? "border-line" : "border-ink"} ${state === "done" ? "bg-ink text-white" : ""}`}>
        {state === "done" ? "✓" : state === "active" ? <span className="h-2 w-2 bg-ink motion-safe:animate-pulse" /> : null}
      </span>
      <span>
        <span className="block font-semibold">
          {title}
          <span className="sr-only">{state === "done" ? " (done)" : state === "active" ? " (in progress)" : " (waiting)"}</span>
        </span>
        {children ? <span className="block text-muted">{children}</span> : null}
      </span>
    </li>
  );
}

function Retry({ job }: { job: JobView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ publicationId: job.publicationId, periodId: job.periodId, timezone: job.timezone }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) router.push(`/generate/${data.jobId}`);
    else {
      setErr(data.error ?? "Couldn't restart. Try again shortly.");
      setBusy(false);
    }
  }
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <button type="button" className={btn.primary} onClick={go} disabled={busy}>
        {busy ? "Starting…" : "Try again"}
      </button>
      <Link href="/" className={btn.quiet}>
        Start over
      </Link>
      {err ? (
        <p role="alert" className="w-full font-semibold text-danger">
          {err}
        </p>
      ) : null}
    </div>
  );
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
