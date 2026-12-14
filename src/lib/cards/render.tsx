import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { FORMATS, SATORI_FONTS, type CardFormat } from "@/components/slides/formats";
import { safeFetch } from "@/lib/security/safe-fetch";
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

const IMAGE_HOSTS = new Set(["substackcdn.com", "substack-post-media.s3.amazonaws.com", "bucketeer-e05bbc84-baa3-437e-9518-adb32be77984.s3.amazonaws.com"]);
const logoCache = new Map<string, string | null>();

/**
 * Fetches a publication logo through the SSRF-safe client (Substack image
 * hosts only, images only, 2 MB cap) and inlines it, so the renderer never
 * fetches arbitrary URLs itself. Failures fall back to no logo.
 */
export async function inlineLogo(url: string | null): Promise<string | null> {
  if (!url) return null;
  if (logoCache.has(url)) return logoCache.get(url)!;
  let result: string | null = null;
  try {
    const sized = url.includes("substackcdn.com/image/fetch/") ? url.replace(/\/image\/fetch\/[^/]*\//, "/image/fetch/w_128,h_128,c_fill,f_png/") : url;
    const res = await safeFetch(sized, { accept: "image", maxBytes: 2 * 1024 * 1024, timeoutMs: 5000, allowHost: (h) => IMAGE_HOSTS.has(h) });
    const type = res.contentType.split(";")[0];
    if (/^image\/(png|jpeg|jpg|gif)$/.test(type)) result = `data:${type};base64,${res.body.toString("base64")}`;
  } catch {
    result = null;
  }
  if (logoCache.size > 200) logoCache.clear();
  logoCache.set(url, result);
  return result;
}

export function siteHost(): string {
  try {
    return new URL(process.env.APP_URL ?? "http://localhost:3000").host;
  } catch {
    return "subwrapped.app";
  }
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
        siteHost={siteHost()}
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
