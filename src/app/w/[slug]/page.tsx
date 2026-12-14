import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MakeYourOwn } from "@/components/player/MakeYourOwn";
import { Player } from "@/components/player/Player";
import { getActiveShareLink, incrementShareViews } from "@/lib/db/repo";
import { inlineLogo } from "@/lib/cards/logo";
import { appHost } from "@/lib/site";

type Params = Promise<{ slug: string }>;

const SLUG = /^[a-z0-9-]{6,80}$/;

async function load(params: Params) {
  const { slug } = await params;
  if (!SLUG.test(slug)) return null;
  const link = await getActiveShareLink(slug);
  return link ? { slug, payload: link.publicPayload } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const data = await load(params);
  if (!data) return { title: "Not found", robots: { index: false } };
  const { payload, slug } = data;
  const title = `${payload.publication.name}: ${payload.periodLabel}, wrapped`;
  const description = `A look back at ${payload.periodLabel} on ${payload.publication.name}, made with Subwrapped from public archive data.`;
  const image = { url: `/api/public/${slug}/cards/og?format=landscape`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    // Shared on purpose, but not something to put in search results.
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", url: `/w/${slug}`, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default function PublicWrappedPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-5 pt-10 text-muted">Loading…</p>}>
      <PublicWrapped params={params} />
    </Suspense>
  );
}

async function PublicWrapped({ params }: { params: Params }) {
  const data = await load(params);
  if (!data) notFound();
  const { payload, slug } = data;
  const [logoSrc] = await Promise.all([inlineLogo(payload.publication.logoUrl), incrementShareViews(slug).catch(() => {})]);
  return (
    <>
      <div className="mx-auto max-w-6xl px-5 pt-6">
        <h1 className="font-display text-[1.5rem] leading-tight font-extrabold sm:text-[1.9rem]">
          {payload.publication.name}: {payload.periodLabel}, wrapped
        </h1>
        <p className="mt-1 text-[0.95rem] text-muted">
          {payload.publication.authorName ? `By ${payload.publication.authorName}. ` : ""}
          Made {new Date(payload.generatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })} from the publication&apos;s public archive.{" "}
          <Link href={payload.publication.baseUrl} className="underline underline-offset-4" rel="noopener">
            Read {payload.publication.name}
          </Link>
        </p>
      </div>
      <Player
        mode="public"
        slides={payload.slides}
        publicationName={payload.publication.name}
        logoUrl={logoSrc}
        brandColor={payload.publication.brandColor}
        siteHost={appHost()}
        cardBase={`/api/public/${slug}/cards`}
        shareSlug={slug}
      />
      <MakeYourOwn slug={slug} />
    </>
  );
}
