import type { CSSProperties, ReactNode } from "react";
import { themeFor, type SlideTheme } from "@/lib/design/themes";
import { formatInt } from "@/lib/format";
import type { SlideOf, SlideSpec } from "@/lib/story/types";
import { WEEKDAY_NAMES } from "@/lib/time/zone";
import { envelopeGlyph, Posty } from "./Posty";
import { clampText, fitFontSize, FORMATS, type CardFormat, type SlideFonts } from "./formats";

/**
 * One slide, drawn on a fixed artboard (1080 wide). Pure inline styles and
 * SVG with explicit flex layout, so the same tree renders in the browser and
 * in Satori for PNG export. Everything sits inside 72 px safe margins.
 */
export interface SlideCanvasProps {
  slide: SlideSpec;
  format: CardFormat;
  fonts: SlideFonts;
  brandColor: string | null;
  index: number;
  total: number;
  publicationName: string;
  logoSrc: string | null;
  siteHost: string;
  /** Browser only: adds reveal classes (disabled under reduced motion by CSS). */
  live?: boolean;
  /** Browser only: renders the primary number (for count-up). */
  renderStat?: (value: string) => ReactNode;
}

interface Ctx extends SlideCanvasProps {
  theme: SlideTheme;
  w: number;
  h: number;
  pad: number;
  /** Height available for the illustration area. */
  visualH: number;
  compact: boolean;
}

const flex = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", ...style });

function reveal(ctx: Ctx, i: number): { className?: string; style?: CSSProperties } {
  return ctx.live ? { className: "sw-reveal", style: { animationDelay: `${80 + i * 90}ms` } } : {};
}

/** Reveal props merged with an element's own style (never overriding layout). */
function rv(ctx: Ctx, i: number, style: CSSProperties): { className?: string; style: CSSProperties } {
  const r = reveal(ctx, i);
  return { className: r.className, style: { ...style, ...r.style } };
}

export function SlideCanvas(props: SlideCanvasProps) {
  const { w, h } = FORMATS[props.format];
  const theme = themeFor(props.slide.theme, props.brandColor);
  if (props.format === "landscape") return <LandscapeCard {...props} theme={theme} w={w} h={h} />;
  const compact = props.format === "square";
  const pad = 72;
  const visualH = props.format === "story" ? 760 : props.format === "portrait" ? 470 : 300;
  const ctx: Ctx = { ...props, theme, w, h, pad, visualH, compact };
  const isLast = props.index === props.total - 1;

  return (
    <div
      style={flex({
        width: w,
        height: h,
        background: theme.bg,
        color: theme.fg,
        flexDirection: "column",
        padding: pad,
        fontFamily: props.fonts.text,
        position: "relative",
        overflow: "hidden",
      })}
    >
      <Header ctx={ctx} />
      <div style={flex({ flex: 1, flexDirection: "column", marginTop: compact ? 28 : 44, minHeight: 0 })}>
        <Body ctx={ctx} />
      </div>
      <Footer ctx={ctx} isLast={isLast} />
    </div>
  );
}

function Header({ ctx }: { ctx: Ctx }) {
  const name = clampText(ctx.publicationName, 44);
  return (
    <div style={flex({ alignItems: "center", justifyContent: "space-between", height: 56 })}>
      <div style={flex({ alignItems: "center", gap: 18, maxWidth: 760 })}>
        {ctx.logoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ctx.logoSrc} width={52} height={52} alt="" style={{ width: 52, height: 52, borderRadius: 8, objectFit: "cover" }} />
        ) : null}
        <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1, fontFamily: ctx.fonts.text }}>{name}</div>
      </div>
      <div style={{ fontSize: 26, fontWeight: 500, fontFamily: ctx.fonts.text, fontVariantNumeric: "tabular-nums" }}>{`${ctx.index + 1}/${ctx.total}`}</div>
    </div>
  );
}

function Footer({ ctx, isLast }: { ctx: Ctx; isLast: boolean }) {
  return (
    <div style={flex({ alignItems: "center", justifyContent: "space-between", height: 48, marginTop: 24 })}>
      <div style={flex({ alignItems: "center", gap: 12, width: 240 })}>
        <svg width="36" height="28" viewBox="0 0 36 28">
          <rect x="2" y="2" width="32" height="24" rx="3" fill="none" stroke={ctx.theme.fg} strokeWidth="3" />
          <path d="M4 4 L18 16 L32 4" fill="none" stroke={ctx.theme.fg} strokeWidth="3" />
        </svg>
        <div style={{ fontSize: 22, fontWeight: 700 }}>Subwrapped</div>
      </div>
      <div style={{ fontSize: 22, fontWeight: 500 }}>{ctx.siteHost}</div>
      <div style={flex({ width: 240, justifyContent: "flex-end", fontSize: 22, fontWeight: 700 })}>{isLast ? "" : "Swipe →"}</div>
    </div>
  );
}

function Headline({ ctx, text, i = 0, maxLines = 3, base }: { ctx: Ctx; text: string; i?: number; maxLines?: number; base?: number }) {
  const width = ctx.w - ctx.pad * 2;
  const size = fitFontSize(text, { base: base ?? (ctx.compact ? 84 : 100), min: 44, width, maxLines, charWidth: 0.54 });
  const r = reveal(ctx, i);
  return (
    <div className={r.className} style={{ ...r.style, fontFamily: ctx.fonts.display, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: -size * 0.025 }}>
      {text}
    </div>
  );
}

function Support({ ctx, text, i = 2, size }: { ctx: Ctx; text: string; i?: number; size?: number }) {
  const r = reveal(ctx, i);
  const s = size ?? (ctx.compact ? 34 : 38);
  return (
    <div className={r.className} style={{ ...r.style, fontSize: s, fontWeight: 500, lineHeight: 1.3, maxWidth: 900, marginTop: ctx.compact ? 18 : 26 }}>
      {text}
    </div>
  );
}

function Footnote({ ctx, text }: { ctx: Ctx; text: string | null }) {
  if (!text) return null;
  return <div style={{ fontSize: 24, fontWeight: 500, lineHeight: 1.35, marginTop: 20, maxWidth: 936 }}>{clampText(text, ctx.compact ? 120 : 190)}</div>;
}

function BigStat({ ctx, value, label, i = 1, base }: { ctx: Ctx; value: string; label: string; i?: number; base?: number }) {
  const width = ctx.w - ctx.pad * 2;
  const size = fitFontSize(value, { base: base ?? (ctx.compact ? 200 : 260), min: 80, width, maxLines: 1, charWidth: 0.6 });
  const r = reveal(ctx, i);
  return (
    <div className={r.className} style={flex({ ...r.style, flexDirection: "column", marginTop: ctx.compact ? 10 : 20 })}>
      <div style={{ fontFamily: ctx.fonts.display, fontWeight: 800, fontSize: size, lineHeight: 0.92, letterSpacing: -size * 0.03, fontVariantNumeric: "tabular-nums" }}>
        {ctx.renderStat ? ctx.renderStat(value) : value}
      </div>
      {label ? <div style={{ fontSize: ctx.compact ? 34 : 40, fontWeight: 700, marginTop: 10 }}>{label}</div> : null}
    </div>
  );
}

function Spacer() {
  return <div style={{ display: "flex", flex: 1 }} />;
}

function Body({ ctx }: { ctx: Ctx }) {
  const s = ctx.slide;
  switch (s.kind) {
    case "intro":
      return <Intro ctx={ctx} slide={s} />;
    case "posts":
      return <PostsSlide ctx={ctx} slide={s} />;
    case "words":
      return <WordsSlide ctx={ctx} slide={s} />;
    case "reading":
      return <ReadingSlide ctx={ctx} slide={s} />;
    case "top_month":
      return <TopMonthSlide ctx={ctx} slide={s} />;
    case "rhythm":
      return <RhythmSlide ctx={ctx} slide={s} />;
    case "longest":
      return <LongestSlide ctx={ctx} slide={s} />;
    case "topics":
      return <TopicsSlide ctx={ctx} slide={s} />;
    case "standout":
      return <StandoutSlide ctx={ctx} slide={s} />;
    case "audio":
      return <AudioSlide ctx={ctx} slide={s} />;
    case "audience":
      return <AudienceSlide ctx={ctx} slide={s} />;
    case "insights":
      return <InsightsSlide ctx={ctx} slide={s} />;
    case "personality":
      return <PersonalitySlide ctx={ctx} slide={s} />;
    case "summary":
      return <SummarySlide ctx={ctx} slide={s} />;
  }
}

/* --------------------------------------------------------------- slides */

function Intro({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"intro"> }) {
  const d = slide.data;
  const width = ctx.w - ctx.pad * 2;
  const yearSize = fitFontSize(d.periodLabel, { base: ctx.compact ? 300 : 380, min: 140, width, maxLines: 1, charWidth: 0.62 });
  const posty = Math.min(ctx.visualH * 0.95, ctx.compact ? 250 : 400);
  const r0 = reveal(ctx, 0);
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <div className={r0.className} style={{ ...r0.style, fontFamily: ctx.fonts.display, fontWeight: 800, fontSize: yearSize, lineHeight: 0.85, letterSpacing: -yearSize * 0.04 }}>
        {d.periodLabel}
      </div>
      <div style={{ marginTop: ctx.compact ? 18 : 30, display: "flex" }}>
        <Headline ctx={ctx} text={slide.headline} i={1} maxLines={2} base={ctx.compact ? 70 : 86} />
      </div>
      <Support ctx={ctx} text={slide.support} />
      <Spacer />
      <div {...rv(ctx, 3, flex({ justifyContent: "flex-end", alignItems: "flex-end" }))}>
        <Posty size={posty} ink="#101216" accent={ctx.theme.accent === ctx.theme.bg ? "#ffd43b" : ctx.theme.accent} pose="cheer" prop="bow" />
      </div>
    </div>
  );
}

function PostsSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"posts"> }) {
  const d = slide.data;
  const width = ctx.w - ctx.pad * 2;
  const height = ctx.visualH - 40;
  // Fit d.dots envelopes into width × height.
  const n = Math.max(1, d.dots);
  let cell = 8;
  for (let c = 120; c >= 8; c -= 1) {
    const cols = Math.floor(width / c);
    const rows = Math.ceil(n / Math.max(1, cols));
    if (cols >= 1 && rows * c * 0.82 <= height) {
      cell = c;
      break;
    }
  }
  const cols = Math.max(1, Math.floor(width / cell));
  const glyphW = cell * 0.78;
  const rows = Math.ceil(n / cols);
  const gridH = rows * cell * 0.82;
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} base={ctx.compact ? 72 : 84} />
      <BigStat ctx={ctx} value={slide.stat!.value} label={slide.stat!.label} />
      <Support ctx={ctx} text={slide.support} />
      <Spacer />
      <div {...rv(ctx, 3, flex({ flexDirection: "column" }))}>
        <svg width={width} height={Math.max(20, gridH)} viewBox={`0 0 ${width} ${Math.max(20, gridH)}`}>
          {Array.from({ length: n }, (_, i) => (
            envelopeGlyph({ key: i, x: (i % cols) * cell, y: Math.floor(i / cols) * cell * 0.82, w: glyphW, fill: i === n - 1 ? ctx.theme.accent : ctx.theme.card, ink: ctx.theme.fg })
          ))}
        </svg>
        {d.perDot > 1 ? <div style={{ fontSize: 22, fontWeight: 500, marginTop: 10 }}>{`Each envelope is ${d.perDot} posts.`}</div> : null}
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function WordsSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"words"> }) {
  const d = slide.data;
  const books = Math.max(1, Math.min(ctx.compact ? 6 : 10, d.comparison?.unit === "novel" ? d.comparison.count : 2));
  const bookH = Math.min(56, (ctx.visualH - 160) / books);
  const colors = [ctx.theme.card, ctx.theme.accent, ctx.theme.fg];
  const stackW = 560;
  const svgH = books * bookH + 8;
  const posty = Math.min(170, ctx.visualH * 0.4);
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      <BigStat ctx={ctx} value={slide.stat!.value} label={slide.stat!.label} base={ctx.compact ? 170 : 210} />
      <Support ctx={ctx} text={slide.support} />
      <Spacer />
      <div {...rv(ctx, 3, flex({ alignItems: "flex-end", gap: 24 }))}>
        <svg width={stackW} height={svgH} viewBox={`0 0 ${stackW} ${svgH}`}>
          {Array.from({ length: books }, (_, i) => {
            const bw = stackW - ((i * 53) % 140) - 20;
            const x = ((i * 37) % 60) + 4;
            const y = svgH - (i + 1) * bookH;
            const fill = colors[i % 3];
            const stroke = fill === ctx.theme.fg ? ctx.theme.card : ctx.theme.fg;
            return (
              <g key={i}>
                <rect x={x} y={y} width={bw} height={bookH - 6} rx="4" fill={fill} stroke={ctx.theme.fg} strokeWidth="4" />
                <rect x={x + 26} y={y + (bookH - 6) * 0.32} width={bw * 0.42} height={(bookH - 6) * 0.36} rx="2" fill="none" stroke={stroke} strokeWidth="3" />
              </g>
            );
          })}
        </svg>
        <Posty size={posty} ink="#101216" accent={ctx.theme.accent} pose="proud" prop="pen" />
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function ReadingSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"reading"> }) {
  const d = slide.data;
  const row = (left: string, right: string, strong = false) => (
    <div style={flex({ justifyContent: "space-between", alignItems: "baseline", fontSize: strong ? (ctx.compact ? 56 : 66) : ctx.compact ? 36 : 42, fontWeight: strong ? 800 : 500, fontFamily: strong ? ctx.fonts.display : ctx.fonts.text, color: ctx.theme.cardFg, marginTop: strong ? 18 : 6 })}>
      <div>{left}</div>
      <div style={{ fontVariantNumeric: "tabular-nums" }}>{right}</div>
    </div>
  );
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={3} />
      <Support ctx={ctx} text={slide.support} i={1} />
      <Spacer />
      <div {...rv(ctx, 2, flex({ flexDirection: "column", background: ctx.theme.card, padding: ctx.compact ? 36 : 52 }))}>
        {row("Words published", formatInt(d.words))}
        {row("÷ reading speed", `${d.wpm} a minute`)}
        <div style={{ display: "flex", height: 4, background: ctx.theme.cardFg, marginTop: 20 }} />
        {row("=", d.durationText, true)}
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function TopMonthSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"top_month"> }) {
  const d = slide.data;
  const width = ctx.w - ctx.pad * 2;
  const chartH = ctx.visualH - 70;
  const max = Math.max(1, ...d.months.map((m) => m.count));
  const n = d.months.length;
  const gap = 14;
  const bw = (width - gap * (n - 1)) / n;
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      <BigStat ctx={ctx} value={slide.stat!.value} label={slide.stat!.label} base={ctx.compact ? 160 : 200} />
      <Support ctx={ctx} text={slide.support} />
      <Spacer />
      <div {...rv(ctx, 3, flex({ flexDirection: "column" }))}>
        <svg width={width} height={chartH} viewBox={`0 0 ${width} ${chartH}`}>
          {d.months.map((m, i) => {
            const bh = Math.max(m.count > 0 ? 8 : 3, (m.count / max) * (chartH - 10));
            const top = i === d.topIndex;
            return (
              <g key={i}>
                <rect x={i * (bw + gap)} y={chartH - 4 - bh} width={bw} height={bh} fill={top ? ctx.theme.fg : "none"} stroke={ctx.theme.fg} strokeWidth="4" />
              </g>
            );
          })}
        </svg>
        <div style={flex({ flexDirection: "row", width, marginTop: 6 })}>
          {d.months.map((m, i) => (
            <div key={i} style={flex({ width: bw, marginRight: i < n - 1 ? gap : 0, justifyContent: "center", fontSize: 24, fontWeight: 700 })}>
              {m.label.slice(0, 1)}
            </div>
          ))}
        </div>
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function RhythmSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"rhythm"> }) {
  const d = slide.data;
  const width = ctx.w - ctx.pad * 2;
  const max = Math.max(1, ...d.weekdays);
  const colW = width / 7;
  // Leaves room for the weekday labels, the "each dot" note and the footnote.
  const chartH = ctx.visualH - 130;
  const r = Math.min(colW * 0.32, 26);
  const perDot = Math.max(1, Math.ceil(max / Math.max(1, Math.floor((chartH - 8) / (r * 2.3)))));
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      {slide.stat ? <BigStat ctx={ctx} value={slide.stat.value} label={slide.stat.label} base={ctx.compact ? 150 : 190} /> : null}
      <Support ctx={ctx} text={slide.support} />
      <Spacer />
      <div {...rv(ctx, 3, flex({ flexDirection: "column" }))}>
        <svg width={width} height={chartH} viewBox={`0 0 ${width} ${chartH}`}>
          {d.weekdays.map((count, i) => {
            const dots = Math.ceil(count / perDot);
            const top = i === d.topWeekday;
            return (
              <g key={i}>
                {Array.from({ length: dots }, (_, j) => (
                  <circle key={j} cx={i * colW + colW / 2} cy={chartH - 4 - r - j * r * 2.3} r={r} fill={top ? ctx.theme.fg : ctx.theme.card} stroke={ctx.theme.fg} strokeWidth="3" />
                ))}
              </g>
            );
          })}
        </svg>
        <div style={flex({ flexDirection: "row", width, marginTop: 6 })}>
          {WEEKDAY_NAMES.map((name, i) => (
            <div key={i} style={flex({ width: colW, justifyContent: "center", fontSize: 26, fontWeight: 700 })}>
              {name.slice(0, 3)}
            </div>
          ))}
        </div>
        {perDot > 1 ? <div style={{ fontSize: 22, fontWeight: 500, marginTop: 8 }}>{`Each dot is ${perDot} posts.`}</div> : null}
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function QuoteCard({ ctx, title, meta, i }: { ctx: Ctx; title: string; meta: string; i: number }) {
  const inner = ctx.w - ctx.pad * 2 - 112;
  const t = clampText(title, 150);
  const size = fitFontSize(t, { base: ctx.compact ? 54 : 66, min: 34, width: inner, maxLines: ctx.compact ? 3 : 4, charWidth: 0.47 });
  return (
    <div {...rv(ctx, i, flex({ flexDirection: "column" }))}>
      <div style={flex({ flexDirection: "column", background: ctx.theme.card, color: ctx.theme.cardFg, padding: 56 })}>
        <div style={{ fontFamily: ctx.fonts.serif, fontSize: size, lineHeight: 1.12 }}>{`“${t}”`}</div>
        <div style={{ fontSize: 28, fontWeight: 700, marginTop: 24 }}>{meta}</div>
      </div>
      <svg width="120" height="56" viewBox="0 0 120 56" style={{ marginLeft: 80 }}>
        <path d="M0 0 L120 0 L24 56 Z" fill={ctx.theme.card} />
      </svg>
    </div>
  );
}

function LongestSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"longest"> }) {
  const d = slide.data;
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      <BigStat ctx={ctx} value={slide.stat!.value} label={slide.stat!.label} base={ctx.compact ? 150 : 200} />
      {ctx.format === "square" ? null : <Support ctx={ctx} text={slide.support} />}
      <Spacer />
      <QuoteCard ctx={ctx} title={d.post.title} meta={new URL(d.post.url).hostname.replace(/^www\./, "")} i={3} />
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function TopicsSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"topics"> }) {
  const d = slide.data;
  const width = ctx.w - ctx.pad * 2;
  const items = d.topics.slice(0, ctx.compact ? 4 : 5);
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={3} />
      <Spacer />
      <div style={flex({ flexDirection: "column", gap: ctx.compact ? 10 : 18 })}>
        {items.map((t, i) => {
          const base = i === 0 ? (ctx.compact ? 104 : 128) : ctx.compact ? 64 : 76;
          const size = fitFontSize(t.label, { base, min: 40, width: width - 220, maxLines: 1, charWidth: 0.58 });
          const r = reveal(ctx, i + 1);
          return (
            <div key={t.label} className={r.className} style={flex({ ...r.style, alignItems: "baseline", justifyContent: "space-between", gap: 24 })}>
              <div style={{ fontFamily: ctx.fonts.display, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: -size * 0.02 }}>{clampText(t.label, 28)}</div>
              <div style={{ fontSize: 30, fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{`${formatInt(t.posts)} posts`}</div>
            </div>
          );
        })}
      </div>
      <Support ctx={ctx} text={slide.support} i={items.length + 1} size={32} />
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function StandoutSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"standout"> }) {
  const d = slide.data;
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      <div style={flex({ alignItems: "center", gap: 28, marginTop: 10 })}>
        <svg width={ctx.compact ? 120 : 150} height={ctx.compact ? 110 : 136} viewBox="0 0 100 90" {...rv(ctx, 1, {})}>
          {d.metric === "likes" ? (
            <path d="M50 86 C 8 58, 0 36, 8 20 C 18 2, 42 4, 50 22 C 58 4, 82 2, 92 20 C 100 36, 92 58, 50 86 Z" fill={ctx.theme.fg} />
          ) : (
            <path d="M10 10 L90 10 L90 62 L44 62 L24 82 L26 62 L10 62 Z" fill={ctx.theme.fg} />
          )}
        </svg>
        <BigStat ctx={ctx} value={slide.stat!.value} label={slide.stat!.label} base={ctx.compact ? 160 : 200} />
      </div>
      <Spacer />
      <QuoteCard ctx={ctx} title={d.post.title} meta={slide.support} i={3} />
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function AudioSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"audio"> }) {
  const width = ctx.w - ctx.pad * 2 - 300;
  const bars = 26;
  const bh = ctx.visualH * 0.6;
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      <BigStat ctx={ctx} value={slide.stat!.value} label={slide.stat!.label} base={ctx.compact ? 130 : 170} />
      <Support ctx={ctx} text={slide.support} />
      <Spacer />
      <div {...rv(ctx, 3, flex({ alignItems: "flex-end", justifyContent: "space-between" }))}>
        <svg width={width} height={bh} viewBox={`0 0 ${width} ${bh}`}>
          {Array.from({ length: bars }, (_, i) => {
            const v = 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));
            const x = (i * width) / bars;
            const hh = v * bh;
            return <rect key={i} x={x} y={(bh - hh) / 2} width={(width / bars) * 0.6} height={hh} rx="6" fill={ctx.theme.fg} />;
          })}
        </svg>
        <Posty size={Math.min(260, ctx.visualH * 0.7)} ink="#101216" accent={ctx.theme.accent} pose="listen" prop="headphones" />
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function AudienceSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"audience"> }) {
  const d = slide.data;
  const width = ctx.w - ctx.pad * 2;
  const chartH = ctx.visualH - 70;
  const max = Math.max(1, ...d.byMonth);
  const n = d.byMonth.length;
  const gap = 12;
  const bw = (width - gap * (n - 1)) / n;
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      <BigStat ctx={ctx} value={slide.stat!.value} label={slide.stat!.label} base={ctx.compact ? 160 : 210} />
      <Support ctx={ctx} text={slide.support} />
      <Spacer />
      <div {...rv(ctx, 3, flex({ flexDirection: "column" }))}>
        <svg width={width} height={chartH} viewBox={`0 0 ${width} ${chartH}`}>
          {d.byMonth.map((v, i) => {
            const bh = Math.max(v > 0 ? 6 : 2, (v / max) * (chartH - 10));
            return <rect key={i} x={i * (bw + gap)} y={chartH - bh} width={bw} height={bh} fill={ctx.theme.fg} />;
          })}
        </svg>
        <div style={flex({ flexDirection: "row", width, marginTop: 6 })}>
          {d.monthLabels.map((label, i) => (
            <div key={i} style={flex({ width: bw, marginRight: i < n - 1 ? gap : 0, justifyContent: "center", fontSize: 24, fontWeight: 700 })}>
              {label}
            </div>
          ))}
        </div>
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function Tick({ color, size = 40 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={{ flexShrink: 0, marginTop: 6 }}>
      <path d="M6 21 L16 31 L35 9" stroke={color} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InsightsSlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"insights"> }) {
  const items = slide.data.items.slice(0, ctx.compact ? 2 : 3);
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} />
      <Spacer />
      <div style={flex({ flexDirection: "column", gap: ctx.compact ? 24 : 40 })}>
        {items.map((text, i) => {
          const r = reveal(ctx, i + 1);
          return (
            <div key={i} className={r.className} style={flex({ ...r.style, gap: 24, alignItems: "flex-start" })}>
              <Tick color={ctx.theme.fg} />
              <div style={{ fontSize: ctx.compact ? 38 : 46, fontWeight: 700, lineHeight: 1.2 }}>{clampText(text, 140)}</div>
            </div>
          );
        })}
      </div>
      <Spacer />
      <div style={{ fontSize: 26, fontWeight: 500 }}>{slide.support}</div>
    </div>
  );
}

const ARCHETYPE_PROPS: Record<string, { pose: "proud" | "read" | "think" | "cheer" | "listen" | "wave"; prop: "glasses" | "pen" | "headphones" | "bow" | "none" }> = {
  "deep-diver": { pose: "read", prop: "glasses" },
  "prolific-publisher": { pose: "cheer", prop: "pen" },
  "consistent-creator": { pose: "proud", prop: "none" },
  "thought-provoker": { pose: "think", prop: "none" },
  broadcaster: { pose: "listen", prop: "headphones" },
  "curious-mind": { pose: "think", prop: "glasses" },
  essayist: { pose: "proud", prop: "pen" },
  dispatcher: { pose: "wave", prop: "none" },
};

function PersonalitySlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"personality"> }) {
  const a = slide.data.archetype;
  const width = ctx.w - ctx.pad * 2;
  const nameSize = fitFontSize(a.name, { base: ctx.compact ? 120 : 150, min: 64, width, maxLines: 2, charWidth: 0.56 });
  const look = ARCHETYPE_PROPS[a.id] ?? { pose: "wave", prop: "none" };
  const r1 = reveal(ctx, 1);
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <div style={{ fontSize: ctx.compact ? 36 : 42, fontWeight: 700 }}>{slide.headline}</div>
      <div className={r1.className} style={{ ...r1.style, fontFamily: ctx.fonts.display, fontWeight: 800, fontSize: nameSize, lineHeight: 0.98, letterSpacing: -nameSize * 0.03, marginTop: 16 }}>
        {a.name}
      </div>
      <Support ctx={ctx} text={a.line} />
      <Spacer />
      <div style={flex({ alignItems: "flex-end", justifyContent: "space-between", gap: 24 })}>
        <div {...rv(ctx, 3, flex({ flexDirection: "column", gap: 14, flex: 1 }))}>
          {a.because.map((b, i) => (
            <div key={i} style={flex({ gap: 16, alignItems: "flex-start" })}>
              <Tick color={ctx.theme.fg} size={34} />
              <div style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.2 }}>{b}</div>
            </div>
          ))}
        </div>
        <Posty size={ctx.format === "story" ? 420 : Math.min(ctx.compact ? 200 : 300, ctx.visualH * 0.75)} ink="#101216" accent={ctx.theme.accent} pose={look.pose} prop={look.prop} />
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

function SummarySlide({ ctx, slide }: { ctx: Ctx; slide: SlideOf<"summary"> }) {
  const d = slide.data;
  const rows = d.rows.slice(0, ctx.compact ? 7 : ctx.format === "story" ? 11 : 9);
  const paperW = ctx.w - ctx.pad * 2;
  const rowSize = ctx.compact ? 32 : 36;
  return (
    <div style={flex({ flexDirection: "column", flex: 1 })}>
      <Headline ctx={ctx} text={slide.headline} maxLines={2} base={ctx.compact ? 70 : 84} />
      <div {...rv(ctx, 1, flex({ flexDirection: "column", marginTop: ctx.compact ? 20 : 36, flex: 1 }))}>
        <div style={flex({ flexDirection: "column", background: "#ffffff", color: "#101216", padding: ctx.compact ? "32px 44px 20px" : "44px 56px 28px" })}>
          <div style={{ fontFamily: ctx.fonts.display, fontWeight: 800, fontSize: ctx.compact ? 40 : 46, lineHeight: 1.05 }}>{clampText(d.publicationName, 48)}</div>
          <div style={{ fontSize: 28, fontWeight: 500, marginTop: 6, marginBottom: ctx.compact ? 14 : 22 }}>{d.periodLabel}</div>
          {rows.map((r) => (
            <div key={r.label} style={flex({ justifyContent: "space-between", alignItems: "baseline", gap: 24, paddingTop: ctx.compact ? 9 : 13, paddingBottom: ctx.compact ? 9 : 13, borderTop: "3px dashed #101216", fontSize: rowSize })}>
              <div style={{ fontWeight: 500 }}>{r.label}</div>
              <div style={{ fontWeight: 800, fontFamily: ctx.fonts.display, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{clampText(r.value, 26)}</div>
            </div>
          ))}
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 18, borderTop: "3px solid #101216", paddingTop: 16 }}>Thank you for writing.</div>
        </div>
        <svg width={paperW} height="24" viewBox={`0 0 ${paperW} 24`}>
          <path d={`M0 0 ${Array.from({ length: Math.ceil(paperW / 24) }, (_, i) => `L${i * 24 + 12} 22 L${Math.min(paperW, (i + 1) * 24)} 0`).join(" ")} Z`} fill="#ffffff" />
        </svg>
      </div>
      <Footnote ctx={ctx} text={slide.footnote} />
    </div>
  );
}

/* ----------------------------------------------------- 1200 × 630 cards */

function LandscapeCard(props: SlideCanvasProps & { theme: SlideTheme; w: number; h: number }) {
  const { slide, theme, w, h, fonts } = props;
  const pad = 64;
  const headline = slide.kind === "intro" ? `${props.publicationName}: ${slide.headline}` : slide.headline;
  const stat = slide.kind === "personality" ? slide.data.archetype.name : slide.stat?.value ?? null;
  const statLabel = slide.kind === "personality" ? "" : slide.stat?.label ?? "";
  const leftW = stat ? 600 : w - pad * 2;
  const hSize = fitFontSize(headline, { base: 76, min: 40, width: leftW, maxLines: 4, charWidth: 0.54 });
  const sSize = stat ? fitFontSize(stat, { base: 170, min: 64, width: w - pad * 2 - leftW - 40, maxLines: 2, charWidth: 0.6 }) : 0;
  const summaryRows = slide.kind === "summary" ? slide.data.rows.slice(0, 4) : [];
  return (
    <div style={flex({ width: w, height: h, background: theme.bg, color: theme.fg, padding: pad, flexDirection: "column", fontFamily: fonts.text })}>
      <div style={flex({ flex: 1, gap: 40 })}>
        <div style={flex({ flexDirection: "column", width: leftW, justifyContent: "center" })}>
          <div style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: hSize, lineHeight: 1.02, letterSpacing: -hSize * 0.02 }}>{headline}</div>
          {summaryRows.length ? (
            <div style={flex({ flexDirection: "column", marginTop: 20, gap: 6 })}>
              {summaryRows.map((r) => (
                <div key={r.label} style={{ fontSize: 30, fontWeight: 700 }}>{`${r.label}: ${r.value}`}</div>
              ))}
            </div>
          ) : null}
        </div>
        {stat ? (
          <div style={flex({ flex: 1, flexDirection: "column", justifyContent: "center" })}>
            <div style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: sSize, lineHeight: 0.95, letterSpacing: -sSize * 0.03 }}>{stat}</div>
            {statLabel ? <div style={{ fontSize: 30, fontWeight: 700, marginTop: 10 }}>{statLabel}</div> : null}
          </div>
        ) : null}
      </div>
      <div style={flex({ justifyContent: "space-between", fontSize: 22, fontWeight: 700 })}>
        <div>{clampText(props.publicationName, 50)}</div>
        <div>{props.siteHost}</div>
      </div>
    </div>
  );
}

