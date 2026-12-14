/**
 * Posty, the recurring character: an envelope that acts out each slide
 * (Flyer Carousel: "a cast, not clip art"). Pure SVG so Satori can draw it.
 */
export type PostyPose = "wave" | "cheer" | "sit" | "read" | "listen" | "proud" | "think";
export type PostyProp = "bow" | "headphones" | "glasses" | "pen" | "none";

export function Posty({
  size,
  ink,
  body = "#ffffff",
  accent,
  pose = "wave",
  prop = "none",
}: {
  size: number;
  ink: string;
  body?: string;
  accent: string;
  pose?: PostyPose;
  prop?: PostyProp;
}) {
  const h = size * 0.95;
  const armsUp = pose === "cheer" || pose === "proud";
  const sleepy = pose === "read";
  return (
    <svg width={size} height={h} viewBox="0 0 220 210" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* legs */}
      {pose !== "sit" ? (
        <g>
          <path d="M80 165 L74 200 L58 200" stroke={ink} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M140 165 L146 200 L162 200" stroke={ink} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        <g>
          <path d="M70 165 L52 172 L36 172" stroke={ink} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M150 165 L168 172 L184 172" stroke={ink} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {/* arms */}
      {armsUp ? (
        <g>
          <path d="M30 95 L8 52" stroke={ink} strokeWidth="8" strokeLinecap="round" />
          <path d="M190 95 L212 52" stroke={ink} strokeWidth="8" strokeLinecap="round" />
        </g>
      ) : pose === "wave" ? (
        <g>
          <path d="M30 105 L10 130" stroke={ink} strokeWidth="8" strokeLinecap="round" />
          <path d="M190 95 L208 58" stroke={ink} strokeWidth="8" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <path d="M30 105 L12 135" stroke={ink} strokeWidth="8" strokeLinecap="round" />
          <path d="M190 105 L208 135" stroke={ink} strokeWidth="8" strokeLinecap="round" />
        </g>
      )}
      {/* body */}
      <rect x="30" y="40" width="160" height="128" rx="10" fill={body} stroke={ink} strokeWidth="8" />
      <path d="M34 46 L110 104 L186 46" stroke={ink} strokeWidth="8" strokeLinejoin="round" fill="none" />
      {prop === "bow" ? (
        <g>
          <rect x="100" y="40" width="20" height="128" fill={accent} stroke={ink} strokeWidth="6" />
          <path d="M110 40 C 80 6, 58 26, 82 40 Z" fill={accent} stroke={ink} strokeWidth="6" strokeLinejoin="round" />
          <path d="M110 40 C 140 6, 162 26, 138 40 Z" fill={accent} stroke={ink} strokeWidth="6" strokeLinejoin="round" />
          <circle cx="110" cy="38" r="9" fill={accent} stroke={ink} strokeWidth="6" />
        </g>
      ) : null}
      {/* eyes */}
      {sleepy ? (
        <g>
          <path d="M66 124 Q 78 116 90 124" stroke={ink} strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M130 124 Q 142 116 154 124" stroke={ink} strokeWidth="7" strokeLinecap="round" fill="none" />
        </g>
      ) : (
        <g>
          <circle cx="78" cy="122" r="9" fill={ink} />
          <circle cx="142" cy="122" r="9" fill={ink} />
        </g>
      )}
      {prop === "glasses" ? (
        <g>
          <circle cx="78" cy="122" r="20" stroke={ink} strokeWidth="6" fill="none" />
          <circle cx="142" cy="122" r="20" stroke={ink} strokeWidth="6" fill="none" />
          <path d="M98 122 L122 122" stroke={ink} strokeWidth="6" />
        </g>
      ) : null}
      {/* mouth */}
      {pose === "think" ? (
        <path d="M98 150 L122 146" stroke={ink} strokeWidth="7" strokeLinecap="round" />
      ) : pose === "cheer" ? (
        <path d="M94 144 Q 110 164 126 144 Z" fill={ink} stroke={ink} strokeWidth="5" strokeLinejoin="round" />
      ) : (
        <path d="M96 146 Q 110 158 124 146" stroke={ink} strokeWidth="7" strokeLinecap="round" fill="none" />
      )}
      {prop === "headphones" ? (
        <g>
          <path d="M40 92 C 40 -6, 180 -6, 180 92" stroke={ink} strokeWidth="10" fill="none" />
          <rect x="22" y="78" width="26" height="44" rx="8" fill={accent} stroke={ink} strokeWidth="6" />
          <rect x="172" y="78" width="26" height="44" rx="8" fill={accent} stroke={ink} strokeWidth="6" />
        </g>
      ) : null}
      {prop === "pen" ? (
        <g>
          <path d="M196 40 L214 22 L222 30 L204 48 Z" fill={accent} stroke={ink} strokeWidth="5" strokeLinejoin="round" />
          <path d="M196 40 L190 56 L204 48" fill={ink} />
        </g>
      ) : null}
    </svg>
  );
}

/** A small envelope glyph used in grids (one per post). */
/** Called as a function (not as a component) because Satori only accepts intrinsic elements inside <svg>. */
export function envelopeGlyph({ key, x, y, w, fill, ink }: { key: string | number; x: number; y: number; w: number; fill: string; ink: string }) {
  const h = w * 0.72;
  const sw = Math.max(1.2, w * 0.08);
  return (
    <g key={key}>
      <rect x={x} y={y} width={w} height={h} rx={w * 0.08} fill={fill} stroke={ink} strokeWidth={sw} />
      <path d={`M${x + sw} ${y + sw} L${x + w / 2} ${y + h * 0.55} L${x + w - sw} ${y + sw}`} stroke={ink} strokeWidth={sw} fill="none" />
    </g>
  );
}
