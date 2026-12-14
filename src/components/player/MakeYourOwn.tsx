"use client";

import Link from "next/link";
import { useEffect } from "react";
import { btn } from "@/components/site/ui";
import { rememberReferrer } from "@/lib/events/client";

/** Call to action on public pages. Remembers which share brought the visitor (referral attribution, no personal data). */
export function MakeYourOwn({ slug }: { slug: string }) {
  useEffect(() => rememberReferrer(slug), [slug]);
  return (
    <section aria-labelledby="own" className="mx-auto mt-12 max-w-2xl px-5 text-center">
      <h2 id="own" className="font-display text-[1.6rem] font-extrabold">
        Write on Substack?
      </h2>
      <p className="mt-2 text-muted">Make one for your own publication. Free, no account, no password.</p>
      <Link href="/" className={`${btn.primary} mt-4`}>
        Make my Wrapped
      </Link>
    </section>
  );
}
