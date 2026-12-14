import type { Metadata } from "next";
import { Suspense } from "react";
import { CountChart } from "@/components/report/MonthlyChart";
import { DeleteReportButton, RegenerateButton } from "@/components/report/ReportActions";
import { ReportNav } from "@/components/report/ReportNav";
import { h2 } from "@/components/site/ui";
import { metricValue } from "@/lib/analytics/types";
import { CATALOGUE, formatMetric, GROUP_ORDER, SOURCE_LABEL } from "@/lib/report/catalogue";
import { loadOwnedReportPage } from "@/lib/services/report-page";
import { MONTH_NAMES, WEEKDAY_NAMES } from "@/lib/time/zone";

export const metadata: Metadata = { title: "Summary", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

export default function SummaryPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-5 pt-10 text-muted">Loading…</p>}>
      <Summary params={params} />
    </Suspense>
  );
}

async function Summary({ params }: { params: Params }) {
  const { report, period, title, notice, through } = await loadOwnedReportPage(params);
  const m = report.metrics;
  const byMonth = metricValue<number[]>(m, "posts.by_month");
  const byWeekday = metricValue<number[]>(m, "posts.by_weekday");
  const personality = report.slides.find((s) => s.kind === "personality");

  const rows = Object.entries(CATALOGUE)
    .map(([id, entry]) => ({ id, entry, metric: m[id] }))
    .filter((r) => r.metric);

  return (
    <>
      <ReportNav id={report.id} current="summary" title={title} />
      <div className="mx-auto max-w-4xl px-5 pt-8">
        <h1 className="font-display text-[2rem] leading-tight font-extrabold sm:text-[2.6rem]">Every number, and where it came from</h1>
        <p className="mt-3 max-w-2xl text-muted">
          {period.label}
          {report.periodComplete ? "" : `, up to ${through}`}. Times and days use {report.timezone.replace(/_/g, " ")}. Generated{" "}
          {new Date(report.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: report.timezone })}.
        </p>
        {notice ? (
          <p role="note" className="mt-4 border-2 border-ink bg-[#ffd43b] px-3 py-2 font-semibold text-[#101216]">
            {notice}
          </p>
        ) : null}

        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          {byMonth && period.months > 1 ? (
            <CountChart
              data={byMonth.map((v, i) => ({ name: MONTH_NAMES[period.startMonth - 1 + i].slice(0, 3), value: v }))}
              label="Posts per month"
              unit="posts"
            />
          ) : null}
          {byWeekday ? <CountChart data={byWeekday.map((v, i) => ({ name: WEEKDAY_NAMES[i].slice(0, 3), value: v }))} label="Posts by day of the week" unit="posts" /> : null}
        </div>

        {GROUP_ORDER.map((group) => {
          const items = rows.filter((r) => r.entry.group === group);
          if (!items.length) return null;
          return (
            <section key={group} aria-labelledby={`g-${group}`} className="mt-12">
              <h2 id={`g-${group}`} className={h2}>
                {group}
              </h2>
              {group === "Subscribers" ? <p className="mt-1 text-muted">Private. From the export you uploaded. Not shown on share links unless you choose to include it.</p> : null}
              <dl className="mt-4 divide-y divide-line border-y border-line">
                {items.map(({ id, entry, metric }) => {
                  const value = formatMetric(id, metric);
                  const p = metric.provenance;
                  return (
                    <div key={id} className="grid gap-1 py-4 sm:grid-cols-[14rem_1fr] sm:gap-6">
                      <dt className="font-semibold">{entry.label}</dt>
                      <dd className="m-0">
                        <span className={`block text-[1.1rem] ${value ? "font-semibold" : "text-muted"}`}>{value ?? "Not available"}</span>
                        <span className="mt-1 block text-[0.9rem] text-muted">
                          {[
                            SOURCE_LABEL[p.source] ?? p.source,
                            p.exactness === "estimated" ? "Estimate" : "Exact",
                            metric.status === "partial" || !p.datasetComplete ? "Partial: some data was missing" : null,
                            p.sensitive ? "Private" : null,
                          ]
                            .filter(Boolean)
                            .join(". ")}
                        </span>
                        <span className="mt-1 block text-[0.9rem] text-muted">{p.method}</span>
                        {p.note ? <span className="mt-1 block text-[0.9rem] text-muted">{p.note}</span> : null}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          );
        })}

        {report.insights.length ? (
          <section aria-labelledby="ins" className="mt-12">
            <h2 id="ins" className={h2}>
              Patterns
            </h2>
            <ul className="mt-4 grid gap-2">
              {report.insights.map((i) => (
                <li key={i.id} className="flex gap-2">
                  <span aria-hidden="true">✓</span>
                  {i.text}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {personality && personality.kind === "personality" ? (
          <section aria-labelledby="pers" className="mt-12">
            <h2 id="pers" className={h2}>
              Why &ldquo;{personality.data.archetype.name}&rdquo;?
            </h2>
            <p className="mt-2 text-muted">For fun. Picked by fixed rules about how often and how long you write, never by what you write about. It won because:</p>
            <ul className="mt-3 grid gap-1">
              {personality.data.archetype.because.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            <p className="mt-3 text-[0.95rem] text-muted">
              <a href="/faq#personality" className="underline underline-offset-4">
                See all the rules
              </a>
            </p>
          </section>
        ) : null}

        <section aria-labelledby="manage" className="mt-16 border-t-2 border-ink pt-8">
          <h2 id="manage" className={h2}>
            Manage this report
          </h2>
          <div className="mt-4 grid gap-4">
            <RegenerateButton publicationId={report.publicationId} periodId={report.periodId} timezone={report.timezone} />
            <DeleteReportButton reportId={report.id} />
          </div>
        </section>
      </div>
    </>
  );
}
