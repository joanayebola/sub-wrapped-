import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportForm } from "@/components/report/ImportForm";
import { ReportNav } from "@/components/report/ReportNav";
import { metricValue } from "@/lib/analytics/types";
import { loadOwnedReportPage } from "@/lib/services/report-page";

export const metadata: Metadata = { title: "Add subscriber data", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

export default function EnhancePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-5 pt-10 text-muted">Loading…</p>}>
      <Enhance params={params} />
    </Suspense>
  );
}

async function Enhance({ params }: { params: Params }) {
  const { report, title, period } = await loadOwnedReportPage(params);
  const current = metricValue<number>(report.metrics, "subscribers.current");
  return (
    <>
      <ReportNav id={report.id} current="enhance" title={title} />
      <div className="mx-auto max-w-2xl px-5 pt-8">
        <h1 className="font-display text-[2rem] leading-tight font-extrabold sm:text-[2.6rem]">Add your subscriber numbers</h1>
        <p className="mt-3 text-[1.05rem]">
          Substack doesn&apos;t show subscriber counts publicly. If you upload the subscriber CSV from your own Substack export, we can add how many people joined during {period.label} and your best month for sign-ups.
        </p>

        <h2 className="mt-8 text-[1.15rem] font-bold">What happens to the file</h2>
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-muted">
          <li>We read it once, on our server, and count sign-ups by month.</li>
          <li>Email addresses are used only to remove duplicates while counting, then discarded. We never store them, or the file.</li>
          <li>We keep the monthly totals so your report can be rebuilt. Delete them here at any time.</li>
          <li>These numbers are private. They only appear on a share link if you tick the box to include them.</li>
        </ul>

        <h2 className="mt-8 text-[1.15rem] font-bold">Getting the file</h2>
        <ol className="mt-2 grid list-decimal gap-1 pl-5 text-muted">
          <li>In Substack, open your publication&apos;s Settings and find Exports.</li>
          <li>Create a new export and download it when it&apos;s ready (it arrives as a .zip).</li>
          <li>Unzip it and pick the subscriber list CSV, the one with email and created_at columns.</li>
        </ol>

        <div className="mt-8">
          <ImportForm reportId={report.id} hasImport={report.hasImport} currentSubscribers={current} />
        </div>
      </div>
    </>
  );
}
