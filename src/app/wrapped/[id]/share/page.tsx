import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportNav } from "@/components/report/ReportNav";
import { ShareManager } from "@/components/report/ShareManager";
import { listShareLinks } from "@/lib/db/repo";
import { loadOwnedReportPage } from "@/lib/services/report-page";
import { inlineLogo } from "@/lib/cards/logo";
import { appHost, appUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Share", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

export default function SharePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-5 pt-10 text-muted">Loading…</p>}>
      <Share params={params} />
    </Suspense>
  );
}

async function Share({ params }: { params: Params }) {
  const { report, title, period } = await loadOwnedReportPage(params);
  const [links, logoSrc] = await Promise.all([listShareLinks(report.id), inlineLogo(report.publication.logoUrl)]);
  return (
    <>
      <ReportNav id={report.id} current="share" title={title} />
      <div className="mx-auto max-w-4xl px-5 pt-8">
        <h1 className="font-display text-[2rem] leading-tight font-extrabold sm:text-[2.6rem]">Share your Wrapped</h1>
        <p className="mt-3 max-w-2xl text-[1.05rem]">
          A share link shows the slides you pick, as they are right now. Anyone with the link can see them. Revoke it whenever you like and it stops working straight away.
        </p>
        <ShareManager
          reportId={report.id}
          origin={appUrl()}
          siteHost={appHost()}
          publicationName={report.publication.name}
          brandColor={report.publication.brandColor}
          logoUrl={logoSrc}
          periodLabel={report.periodComplete ? period.label : `${period.label} so far`}
          slides={report.slides}
          links={links.map((l) => ({ id: l.id, slug: l.slug, slides: l.slideIds.length, includePrivate: l.includePrivate, viewCount: l.viewCount, createdAt: l.createdAt, revokedAt: l.revokedAt }))}
        />
      </div>
    </>
  );
}
