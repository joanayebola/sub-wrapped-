import type { Metadata } from "next";
import { Suspense } from "react";
import { Progress } from "@/components/generate/Progress";

export const metadata: Metadata = { title: "Reading your archive", robots: { index: false } };

type Params = Promise<{ jobId: string }>;

export default function JobPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-10 sm:pt-16">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <JobProgress params={params} />
      </Suspense>
    </div>
  );
}

async function JobProgress({ params }: { params: Params }) {
  const { jobId } = await params;
  return <Progress jobId={jobId} />;
}
