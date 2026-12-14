"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BROWSER_FONTS, FORMATS, type CardFormat } from "./formats";
import { SlideCanvas } from "./SlideCanvas";
import type { SlideSpec } from "@/lib/story/types";

/**
 * Renders a fixed-size artboard scaled to the width of its container. The
 * slide is drawn at full resolution and scaled with a transform, so the
 * browser and the exported PNG share one layout.
 */
export function ScaledSlide({
  slide,
  format = "portrait",
  index,
  total,
  publicationName,
  brandColor,
  logoSrc,
  siteHost,
  live = false,
  renderStat,
  decorative = false,
}: {
  slide: SlideSpec;
  format?: CardFormat;
  index: number;
  total: number;
  publicationName: string;
  brandColor: string | null;
  logoSrc: string | null;
  siteHost: string;
  live?: boolean;
  renderStat?: (value: string) => ReactNode;
  decorative?: boolean;
}) {
  const { w, h } = FORMATS[format];
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / w);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);

  return (
    <div
      ref={ref}
      className="relative w-full overflow-hidden"
      style={{ aspectRatio: `${w} / ${h}` }}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : slide.alt}
      aria-hidden={decorative || undefined}
    >
      {scale !== null ? (
        <div aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          <SlideCanvas
            slide={slide}
            format={format}
            fonts={BROWSER_FONTS}
            brandColor={brandColor}
            index={index}
            total={total}
            publicationName={publicationName}
            logoSrc={logoSrc}
            siteHost={siteHost}
            live={live}
            renderStat={renderStat}
          />
        </div>
      ) : null}
    </div>
  );
}
