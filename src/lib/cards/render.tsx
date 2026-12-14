import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { FORMATS, SATORI_FONTS, type CardFormat } from "@/components/slides/formats";
import { inlineLogo } from "./logo";
import { appHost } from "@/lib/site";
import type { SlideSpec } from "@/lib/story/types";

const FONT_DIR = path.join(process.cwd(), "src/assets/fonts");

type FontDef = { name: string; data: ArrayBuffer; weight: 400 | 500 | 700 | 800; style: "normal" };
let fontsPromise: Promise<FontDef[]> | null = null;

function loadFonts(): Promise<FontDef[]> {
  fontsPromise ??= Promise.all([
    readFile(path.join(FONT_DIR, "display-800.ttf")).then((b) => ({ name: SATORI_FONTS.display, data: toArrayBuffer(b), weight: 800 as const, style: "normal" as const })),
    readFile(path.join(FONT_DIR, "text-500.ttf")).then((b) => ({ name: SATORI_FONTS.text, data: toArrayBuffer(b), weight: 500 as const, style: "normal" as const })),
    readFile(path.join(FONT_DIR, "text-700.ttf")).then((b) => ({ name: SATORI_FONTS.text, data: toArrayBuffer(b), weight: 700 as const, style: "normal" as const })),
    readFile(path.join(FONT_DIR, "display-800.ttf")).then((b) => ({ name: SATORI_FONTS.text, data: toArrayBuffer(b), weight: 800 as const, style: "normal" as const })),
    readFile(path.join(FONT_DIR, "serif-400.ttf")).then((b) => ({ name: SATORI_FONTS.serif, data: toArrayBuffer(b), weight: 400 as const, style: "normal" as const })),
  ]);
  return fontsPromise;
}

function toArrayBuffer(b: Buffer): ArrayBuffer {
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

export async function renderSlidePng(opts: {
  slide: SlideSpec;
  slides: SlideSpec[];
  format: CardFormat;
  publicationName: string;
  brandColor: string | null;
  logoUrl: string | null;
  cacheSeconds: number;
  filename: string;
  download: boolean;
}): Promise<Response> {
  const { w, h } = FORMATS[opts.format];
  const [fonts, logo] = await Promise.all([loadFonts(), inlineLogo(opts.logoUrl)]);
  const index = Math.max(0, opts.slides.findIndex((s) => s.id === opts.slide.id));
  const img = new ImageResponse(
    (
      <SlideCanvas
        slide={opts.slide}
        format={opts.format}
        fonts={SATORI_FONTS}
        brandColor={opts.brandColor}
        index={index}
        total={opts.slides.length}
        publicationName={opts.publicationName}
        logoSrc={logo}
        siteHost={appHost()}
      />
    ),
    { width: w, height: h, fonts },
  );
  const headers = new Headers(img.headers);
  headers.set("cache-control", opts.cacheSeconds > 0 ? `public, max-age=${opts.cacheSeconds}, s-maxage=${opts.cacheSeconds}` : "private, no-store");
  headers.set("content-disposition", `${opts.download ? "attachment" : "inline"}; filename="${opts.filename}"`);
  headers.set("x-content-type-options", "nosniff");
  return new Response(img.body, { status: 200, headers });
}

export function cardFilename(publicationName: string, periodLabel: string, index: number, slideId: string, format: CardFormat): string {
  const base = `${publicationName}-${periodLabel}`
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  return `${base}-${String(index + 1).padStart(2, "0")}-${slideId}-${format}.png`;
}
