"use client";

import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScaledSlide } from "@/components/slides/ScaledSlide";
import { FORMATS, type CardFormat } from "@/components/slides/formats";
import { btn } from "@/components/site/ui";
import { trackClient } from "@/lib/events/client";
import type { SlideSpec } from "@/lib/story/types";
import { CountUp } from "./CountUp";

export interface PlayerProps {
  slides: SlideSpec[];
  publicationName: string;
  logoUrl: string | null;
  brandColor: string | null;
  siteHost: string;
  /** Base path of the card image endpoint, e.g. /api/cards/<reportId>. */
  cardBase: string;
  mode: "owner" | "public";
  reportId?: string;
  shareSlug?: string;
  /** Owner-only links shown on the last slide. */
  endLinks?: Array<{ href: string; label: string; primary?: boolean }>;
  notice?: string | null;
}

function cardUrl(base: string, slideId: string, format: CardFormat, download: boolean) {
  return `${base}/${encodeURIComponent(slideId)}?format=${format}${download ? "&download=1" : ""}`;
}

export function Player(props: PlayerProps) {
  const { slides } = props;
  const total = slides.length;
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [format, setFormat] = useState<CardFormat>("portrait");
  const [seen, setSeen] = useState(() => new Set<number>([0]));
  const completed = useRef(false);
  const stage = useRef<HTMLDivElement>(null);

  // Tall phone screens get the 9:16 story artboard; everything else gets 4:5.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px) and (min-aspect-ratio: 0/1) and (max-aspect-ratio: 10/16)");
    const update = () => setFormat(mq.matches ? "story" : "portrait");
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    trackClient(props.mode === "owner" ? "wrapped_viewed" : "public_wrapped_viewed", { reportId: props.reportId, shareSlug: props.shareSlug, props: { slides: total } });
  }, [props.mode, props.reportId, props.shareSlug, total]);

  const go = useCallback(
    (next: number) => {
      if (next < 0 || next >= total) return;
      setDir(next > index ? 1 : -1);
      setIndex(next);
      setSeen((s) => new Set(s).add(next));
      trackClient("slide_viewed", { reportId: props.reportId, shareSlug: props.shareSlug, props: { slide: slides[next].kind, index: next } });
      if (next === total - 1 && !completed.current) {
        completed.current = true;
        trackClient("wrapped_completed", { reportId: props.reportId, shareSlug: props.shareSlug });
      }
    },
    [index, total, slides, props.reportId, props.shareSlug],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(t.tagName) && e.key === " ") return;
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
      if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(total - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, total]);

  function onDragEnd(_: unknown, info: PanInfo) {
    const dx = info.offset.x;
    const v = info.velocity.x;
    if (dx < -60 || v < -400) go(index + 1);
    else if (dx > 60 || v > 400) go(index - 1);
  }

  function onTap(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    if (x < 0.3) go(index - 1);
    else go(index + 1);
  }

  const slide = slides[index];
  const { w, h } = FORMATS[format];
  const isLast = index === total - 1;
  const offset = reduce ? 0 : 16;

  return (
    <div className="mx-auto flex w-full flex-col px-3 pt-3 sm:px-5" style={{ maxWidth: `max(320px, calc((100dvh - 300px) * ${(w / h).toFixed(4)}))` }}>
      {props.notice ? (
        <p role="note" className="mb-3 border-2 border-ink bg-[#ffd43b] px-3 py-2 text-[0.95rem] font-semibold text-[#101216]">
          {props.notice}
        </p>
      ) : null}

      {/* Progress: one segment per slide, each a button. */}
      <nav aria-label="Slides" className="mb-3">
        <ol className="flex gap-1">
          {slides.map((s, i) => (
            <li key={s.id} className="flex-1">
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Slide ${i + 1} of ${total}: ${s.headline}`}
                aria-current={i === index ? "step" : undefined}
                className="group flex h-11 w-full items-center"
              >
                <span className={`block h-1.5 w-full transition-colors ${i === index ? "bg-ink" : seen.has(i) ? "bg-[#7d8794]" : "bg-line"} group-hover:bg-ink`} />
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div
        ref={stage}
        className="relative touch-pan-y select-none"
        style={{ aspectRatio: `${w} / ${h}` }}
        aria-roledescription="carousel"
        aria-label={`${props.publicationName} Wrapped`}
      >
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={`${slide.id}-${format}`}
            custom={dir}
            className="absolute inset-0 cursor-pointer"
            initial={{ opacity: 0, x: dir * offset }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -dir * offset }}
            transition={{ duration: reduce ? 0 : 0.24, ease: [0.2, 0.7, 0.2, 1] }}
            drag={reduce ? false : "x"}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            onDragEnd={onDragEnd}
            onClick={onTap}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${total}`}
          >
            <ScaledSlide
              slide={slide}
              format={format}
              index={index}
              total={total}
              publicationName={props.publicationName}
              brandColor={props.brandColor}
              logoSrc={props.logoUrl}
              siteHost={props.siteHost}
              live={!reduce}
              renderStat={(v) => <CountUp value={v} />}
            />
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="sr-only" aria-live="polite">
        {`Slide ${index + 1} of ${total}. ${slide.alt}`}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" className={btn.secondary} onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous slide">
          ← <span className="hidden sm:inline">Back</span>
        </button>
        <SlideActions {...props} slide={slide} />
        {isLast ? (
          <button type="button" className={btn.secondary} onClick={() => go(0)}>
            Replay
          </button>
        ) : (
          <button type="button" className={btn.secondary} onClick={() => go(index + 1)} aria-label="Next slide">
            <span className="hidden sm:inline">Next</span> →
          </button>
        )}
      </div>

      {isLast && props.endLinks?.length ? (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {props.endLinks.map((l) => (
            <Link key={l.href} href={l.href} className={l.primary ? btn.primary : btn.secondary}>
              {l.label}
            </Link>
          ))}
        </div>
      ) : null}
      <p className="mt-4 text-center text-[0.9rem] text-muted">Swipe, tap the right side, or use the arrow keys.</p>
    </div>
  );
}

function SlideActions(props: PlayerProps & { slide: SlideSpec }) {
  const { slide } = props;
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function shareImage() {
    const url = cardUrl(props.cardBase, slide.id, "story", false);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("render");
      const blob = await res.blob();
      const file = new File([blob], `${slide.id}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: slide.alt });
        trackClient("card_downloaded", { reportId: props.reportId, shareSlug: props.shareSlug, props: { slide: slide.kind, format: "story", via: "share" } });
        return;
      }
      setMsg("Your browser can't share images directly. Use Download instead.");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setMsg("Couldn't prepare that image. Try Download.");
    }
  }

  const canShareFiles = typeof navigator !== "undefined" && "canShare" in navigator;

  return (
    <div ref={ref} className="relative">
      <button type="button" className={btn.secondary} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        Save this slide
      </button>
      {open ? (
        <div className="absolute bottom-full left-1/2 z-20 mb-2 w-64 -translate-x-1/2 border-2 border-ink bg-surface p-2 shadow-[4px_4px_0_#101216]">
          <p className="px-2 pt-1 pb-2 text-[0.85rem] text-muted">Download as an image</p>
          <ul>
            {(Object.keys(FORMATS) as CardFormat[]).map((f) => (
              <li key={f}>
                <a
                  href={cardUrl(props.cardBase, slide.id, f, true)}
                  download
                  className="flex min-h-11 items-center justify-between gap-2 px-2 hover:bg-bg"
                  onClick={() => trackClient("card_downloaded", { reportId: props.reportId, shareSlug: props.shareSlug, props: { slide: slide.kind, format: f } })}
                >
                  <span className="font-semibold">{FORMATS[f].label}</span>
                  <span className="text-[0.85rem] text-muted">
                    {FORMATS[f].w}×{FORMATS[f].h}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {canShareFiles ? (
            <button type="button" className="mt-1 flex min-h-11 w-full items-center px-2 font-semibold hover:bg-bg" onClick={shareImage}>
              Share image…
            </button>
          ) : null}
          {msg ? (
            <p role="status" className="px-2 pt-1 text-[0.85rem]">
              {msg}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
