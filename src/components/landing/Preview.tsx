"use client";

import { ScaledSlide } from "@/components/slides/ScaledSlide";
import type { SlideSpec } from "@/lib/story/types";

export function Preview({ slides, publicationName, siteHost }: { slides: SlideSpec[]; publicationName: string; siteHost: string }) {
  const pick = ["intro", "words", "rhythm", "standout"].map((id) => slides.find((s) => s.id === id)).filter((s): s is SlideSpec => !!s);
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {pick.map((s) => (
        <figure key={s.id} className="m-0">
          <ScaledSlide slide={s} index={slides.indexOf(s)} total={slides.length} publicationName={publicationName} brandColor={null} logoSrc={null} siteHost={siteHost} />
          <figcaption className="sr-only">{s.alt}</figcaption>
        </figure>
      ))}
    </div>
  );
}
