import type { Metadata } from "next";
import { Suspense } from "react";
import { Confirm } from "@/components/generate/Confirm";
import { getEnv } from "@/lib/config/env";

export const metadata: Metadata = { title: "Check your publication", robots: { index: false } };

export default function GeneratePage() {
  const firstYear = getEnv().FIRST_REPORT_YEAR;
  return (
    <div className="mx-auto max-w-2xl px-5 pt-10 sm:pt-16">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Confirm firstYear={firstYear} />
      </Suspense>
    </div>
  );
}
