"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ScaledSlide } from "@/components/slides/ScaledSlide";
import { btn, card, h2 } from "@/components/site/ui";
import type { SlideSpec } from "@/lib/story/types";

interface LinkView {
  id: string;
  slug: string;
  slides: number;
  includePrivate: boolean;
  viewCount: number;
  createdAt: string;
  revokedAt: string | null;
}

export function ShareManager(props: {
  reportId: string;
  origin: string;
  siteHost: string;
  publicationName: string;
  brandColor: string | null;
  logoUrl: string | null;
  periodLabel: string;
  slides: SlideSpec[];
  links: LinkView[];
}) {
  const router = useRouter();
  const { slides } = props;
  const [includePrivate, setIncludePrivate] = useState(false);
  const [selected, setSelected] = useState(() => new Set(slides.filter((s) => s.shareable && !s.sensitive).map((s) => s.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const hasPrivate = slides.some((s) => s.sensitive);

  const allowed = (s: SlideSpec) => (s.sensitive ? includePrivate : s.shareable);
  const chosen = slides.filter((s) => selected.has(s.id) && allowed(s));

  function toggle(id: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${props.reportId}/share`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slideIds: chosen.map((s) => s.id), includePrivate }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't make a link. Try again.");
      setCreated(`${props.origin}/w/${data.link.slug}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't make a link.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    const res = await fetch(`/api/share/${id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
    else setError("Couldn't revoke that link. Try again.");
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("Couldn't copy. Select the text and copy it yourself.");
    }
  }

  const shareText = (url: string) => `My ${props.periodLabel} on Substack, wrapped: ${url}`;
  const active = props.links.filter((l) => !l.revokedAt);
  const revoked = props.links.filter((l) => l.revokedAt);

  return (
    <div className="mt-8 grid gap-10">
      {created ? (
        <section aria-labelledby="new-link" className="border-2 border-ink bg-surface p-5">
          <h2 id="new-link" className="text-[1.25rem] font-bold">
            Your link is ready
          </h2>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input readOnly value={created} aria-label="Share link" className="min-h-12 w-full rounded-sm border-2 border-line bg-bg px-3" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className={btn.primary} onClick={() => copy(created, "link")}>
              {copied === "link" ? "Copied" : "Copy link"}
            </button>
          </div>
          <p className="mt-4 text-[0.95rem] font-semibold">Suggested text</p>
          <p className="mt-1 rounded-sm bg-bg p-3">{shareText(created)}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className={btn.secondary} onClick={() => copy(shareText(created), "text")}>
              {copied === "text" ? "Copied" : "Copy text"}
            </button>
            {typeof navigator !== "undefined" && "share" in navigator ? (
              <button type="button" className={btn.secondary} onClick={() => navigator.share({ url: created, text: shareText(created) }).catch(() => {})}>
                Share…
              </button>
            ) : null}
            <a href={created} target="_blank" rel="noopener" className={btn.quiet}>
              Open it
            </a>
          </div>
          <p role="status" className="sr-only">
            {copied ? `Copied ${copied}` : ""}
          </p>
        </section>
      ) : null}

      <section aria-labelledby="pick">
        <h2 id="pick" className={h2}>
          Pick the slides
        </h2>
        {hasPrivate ? (
          <label className={`${card} mt-4 flex cursor-pointer items-start gap-3 p-4`}>
            <input type="checkbox" className="mt-1 h-5 w-5 accent-[#1f3fd8]" checked={includePrivate} onChange={(e) => setIncludePrivate(e.target.checked)} />
            <span>
              <span className="block font-semibold">Include my subscriber numbers</span>
              <span className="block text-muted">Off by default. Turn on only if you&apos;re happy for anyone with the link to see them.</span>
            </span>
          </label>
        ) : null}
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {slides.map((s, i) => {
            const ok = allowed(s);
            const on = ok && selected.has(s.id);
            return (
              <li key={s.id}>
                <label className={`block cursor-pointer ${ok ? "" : "cursor-not-allowed opacity-50"}`}>
                  <span className={`block border-4 ${on ? "border-ink" : "border-transparent"}`}>
                    <ScaledSlide slide={s} index={i} total={slides.length} publicationName={props.publicationName} brandColor={props.brandColor} logoSrc={props.logoUrl} siteHost={props.siteHost} decorative />
                  </span>
                  <span className="mt-1 flex min-h-11 items-center gap-2">
                    <input type="checkbox" className="h-5 w-5 accent-[#1f3fd8]" checked={on} disabled={!ok} onChange={() => toggle(s.id)} />
                    <span className="text-[0.95rem] font-semibold">
                      {s.headline}
                      {s.sensitive ? <span className="block text-[0.85rem] font-normal text-muted">Private</span> : null}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" className={btn.primary} onClick={create} disabled={busy || chosen.length === 0}>
            {busy ? "Making link…" : `Make a link with ${chosen.length} slide${chosen.length === 1 ? "" : "s"}`}
          </button>
          {error ? (
            <p role="alert" className="font-semibold text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="links">
        <h2 id="links" className={h2}>
          Your links
        </h2>
        {active.length === 0 ? <p className="mt-3 text-muted">No active links. Your Wrapped is private.</p> : null}
        <ul className="mt-4 grid gap-3">
          {active.map((l) => {
            const url = `${props.origin}/w/${l.slug}`;
            return (
              <li key={l.id} className={`${card} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}>
                <div className="min-w-0">
                  <a href={url} className="block truncate font-semibold underline underline-offset-4" target="_blank" rel="noopener">
                    {url.replace(/^https?:\/\//, "")}
                  </a>
                  <p className="text-[0.9rem] text-muted">
                    {l.slides} slides{l.includePrivate ? ", includes subscriber numbers" : ""}. Opened {l.viewCount} time{l.viewCount === 1 ? "" : "s"}. Made {new Date(l.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" className={btn.secondary} onClick={() => copy(url, l.id)}>
                    {copied === l.id ? "Copied" : "Copy"}
                  </button>
                  <button type="button" className={btn.danger} onClick={() => revoke(l.id)}>
                    Revoke
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {revoked.length ? <p className="mt-3 text-[0.9rem] text-muted">{revoked.length} revoked link{revoked.length === 1 ? "" : "s"} no longer work.</p> : null}
      </section>
    </div>
  );
}
