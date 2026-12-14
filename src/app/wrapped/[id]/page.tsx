import type { Metadata } from "next";
import { Suspense } from "react";
import { Player } from "@/components/player/Player";
import { ReportNav } from "@/components/report/ReportNav";
import { loadOwnedReportPage } from "@/lib/services/report-page";
import { inlineLogo } from "@/lib/cards/logo";
import { appHost } from "@/lib/site";

export const metadata: Metadata = { title: "Your Wrapped", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

export default function WrappedPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-5 pt-10 text-muted">Loading your Wrapped…</p>}>
      <Wrapped params={params} />
    </Suspense>
  );
}

async function Wrapped({ params }: { params: Params }) {
  const { report, title, notice } = await loadOwnedReportPage(params);
  const logoSrc = await inlineLogo(report.publication.logoUrl);
  if (report.status === "empty" || report.slides.length === 0) {
    return (
      <>
        <ReportNav id={report.id} current="wrapped" title={title} />
        <div className="mx-auto max-w-2xl px-5 pt-10">
          <p className="text-[1.1rem]">There were no public posts in this period, so there&apos;s nothing to wrap.</p>
        </div>
      </>
    );
  }
  return (
    <>
      <ReportNav id={report.id} current="wrapped" title={title} />
      <h1 className="sr-only">{title}</h1>
      <Player
        mode="owner"
        slides={report.slides}
        publicationName={report.publication.name}
        logoUrl={logoSrc}
        brandColor={report.publication.brandColor}
        siteHost={appHost()}
        cardBase={`/api/cards/${report.id}`}
        reportId={report.id}
        notice={notice}
        endLinks={[
          { href: `/wrapped/${report.id}/share`, label: "Share it", primary: true },
          { href: `/wrapped/${report.id}/summary`, label: "See every number" },
        ]}
      />
    </>
  );
}
