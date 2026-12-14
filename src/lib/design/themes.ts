import { bestTextOn, contrastRatio, INK, PAPER } from "./contrast";

/**
 * Slide grounds. One flat colour per slide (Flyer Carousel rule), text in ink
 * or paper by computed contrast, one graphic accent per ground. Ratios are
 * asserted in tests/unit/design-and-slides.test.ts; all text pairs are at least 4.5:1.
 */
export type ThemeId = "cobalt" | "lemon" | "signal" | "night" | "tangerine" | "sky" | "mint" | "violet" | "pink" | "lime" | "paper" | "brand";

export interface SlideTheme {
  id: ThemeId;
  name: string;
  bg: string;
  fg: string;
  /** Graphic accent for illustrations and the highlighted bar. Never used for body text. */
  accent: string;
  /** Contrasting fill for paper cards placed on the ground. */
  card: string;
  cardFg: string;
}

const t = (id: ThemeId, name: string, bg: string, accent: string, card = PAPER): SlideTheme => ({
  id,
  name,
  bg,
  fg: bestTextOn(bg).color,
  accent,
  card,
  cardFg: bestTextOn(card).color,
});

export const THEMES: Record<Exclude<ThemeId, "brand">, SlideTheme> = {
  cobalt: t("cobalt", "Cobalt", "#1f3fd8", "#ffd43b"),
  lemon: t("lemon", "Lemon", "#ffd43b", "#d7261e"),
  signal: t("signal", "Signal red", "#c8231b", "#ffd43b"),
  night: t("night", "Night", "#14213d", "#3ab4f2"),
  tangerine: t("tangerine", "Tangerine", "#ff7a1a", "#14213d"),
  sky: t("sky", "Sky", "#3ab4f2", "#14213d"),
  mint: t("mint", "Mint", "#087a52", "#b6f03c"),
  violet: t("violet", "Violet", "#5a2bd6", "#ff5fa2"),
  pink: t("pink", "Pink", "#ff5fa2", "#14213d"),
  lime: t("lime", "Lime", "#b6f03c", "#5a2bd6"),
  paper: t("paper", "Paper", "#f1f4f7", "#1f3fd8", "#ffffff"),
};

/**
 * The publication's own brand colour, when Substack exposes one and it can
 * carry text at 4.5:1 in ink or paper. Otherwise null.
 */
export function brandTheme(hex: string | null | undefined): SlideTheme | null {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const text = bestTextOn(hex);
  if (text.ratio < 4.5) return null;
  const accent = text.color === INK ? "#ffffff" : "#101216";
  return { id: "brand", name: "Brand", bg: hex, fg: text.color, accent, card: PAPER, cardFg: INK };
}

export function themeFor(id: ThemeId, brand: string | null | undefined): SlideTheme {
  if (id === "brand") return brandTheme(brand) ?? THEMES.cobalt;
  return THEMES[id];
}

export function textContrast(theme: SlideTheme): number {
  return contrastRatio(theme.fg, theme.bg);
}

/** Website tokens (Unvibe: cool neutrals, one accent for the one action). Mirrored in globals.css. */
export const SITE = {
  bg: "#f3f5f8",
  surface: "#ffffff",
  text: "#0f1419",
  textMuted: "#46505c",
  line: "#d3d9e0",
  accent: "#1f3fd8",
  accentFg: "#ffffff",
  danger: "#b42318",
  ink: "#101216",
} as const;
