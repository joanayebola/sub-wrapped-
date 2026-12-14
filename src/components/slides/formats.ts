export type CardFormat = "story" | "portrait" | "square" | "landscape";

export const FORMATS: Record<CardFormat, { w: number; h: number; label: string; use: string }> = {
  story: { w: 1080, h: 1920, label: "Story", use: "Instagram and WhatsApp stories, TikTok" },
  portrait: { w: 1080, h: 1350, label: "Portrait", use: "Instagram, LinkedIn and Substack Notes posts" },
  square: { w: 1080, h: 1080, label: "Square", use: "X, LinkedIn, Threads, Bluesky" },
  landscape: { w: 1200, h: 630, label: "Link preview", use: "Link previews and X cards" },
};

export const CARD_FORMATS = Object.keys(FORMATS) as CardFormat[];

export function isCardFormat(v: string | null | undefined): v is CardFormat {
  return !!v && v in FORMATS;
}

/** Font family names. Satori registers these names; the browser maps them to next/font variables. */
export interface SlideFonts {
  display: string;
  text: string;
  serif: string;
}

export const SATORI_FONTS: SlideFonts = { display: "Display", text: "Text", serif: "Serif" };
export const BROWSER_FONTS: SlideFonts = {
  display: "var(--font-display), 'Arial Black', sans-serif",
  text: "var(--font-text), 'Helvetica Neue', Arial, sans-serif",
  serif: "var(--font-serif), Georgia, serif",
};

/**
 * Deterministic text fitting: estimates wrapped line count from average glyph
 * width and shrinks the size until the text fits in `maxLines`. Keeps long
 * publication names and titles from clipping in exports.
 */
export function fitFontSize(text: string, opts: { base: number; min: number; width: number; maxLines: number; charWidth?: number }): number {
  const cw = opts.charWidth ?? 0.56;
  const words = text.split(/\s+/).filter(Boolean);
  for (let size = opts.base; size >= opts.min; size -= 2) {
    const perLine = opts.width / (size * cw);
    let lines = 1;
    let used = 0;
    for (const w of words) {
      const len = w.length;
      if (len > perLine) {
        lines += Math.ceil(len / perLine);
        used = 0;
        continue;
      }
      if (used === 0) used = len;
      else if (used + 1 + len <= perLine) used += 1 + len;
      else {
        lines++;
        used = len;
      }
    }
    if (lines <= opts.maxLines) return size;
  }
  return opts.min;
}

/** Truncates at a word boundary with an ellipsis. */
export function clampText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}
