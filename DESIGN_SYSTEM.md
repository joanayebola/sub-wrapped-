# Design system

The attached design kit is the source of truth. It sets two rule sets: one for the website ("Unvibe") and one for the slides ("Flyer Carousel"). This document records how Subwrapped applies them. All contrast ratios below are computed (WCAG 2.x), not estimated by eye; `tests/unit/design-and-slides.test.ts` asserts every slide text pair is at least 4.5:1.

## Website

**Feel.** Quiet and editorial. A cool, light page with ink-black type, where space and type size separate sections. The slides bring the colour, so the site around them stays calm.

**Not used.** Gradients, glassmorphism, glows, eyebrow labels, middot pills, thick side borders, emoji icons, numbered "01 02 03" headings, and hype copy.

### Colour tokens (`src/app/globals.css`)

| Token | Value | Use | Contrast |
| --- | --- | --- | --- |
| `bg` | `#f3f5f8` | Page | ink on bg 16.9:1 |
| `surface` | `#ffffff` | Cards, fields | |
| `ink` | `#0f1419` | Text | |
| `muted` | `#46505c` | Secondary text | 7.5:1 on bg, 8.2:1 on surface |
| `line` | `#d3d9e0` | Field borders and tables only | Decorative, not text |
| `accent` | `#1f3fd8` | One primary action per screen, links, focus ring | White on accent 7.6:1; accent on bg 7.0:1 |
| `danger` | `#b42318` | Errors, delete | 6.6:1 on surface |
| `ok` | `#087a52` | Success messages | 5.4:1 on surface |

### Type

**Two families.** Both are self-hosted by `next/font` with `display: swap`, and the display face is preloaded.

- **Radio Canada Big** sets display and UI. It is a broadcaster's sans with open, slightly squared letters, which suits a product about dispatches without being a default grotesque. The kit bans Inter, Roboto, Poppins, Montserrat, DM Sans, Space Grotesk, Geist, any "Grotesk", Playfair, Fraunces and Instrument Serif. Radio Canada Big is the alternative the kit itself shows.
- **Newsreader** sets quoted post titles. It is a serif drawn for reading news, so a writer's headline reads as writing rather than as UI.

**Weights.** 400, 500 and 700. Digits that line up use `tabular-nums`.

**Copy.** Sentence case everywhere. Plain words: "Make my Wrapped", not "Unlock your story".

### Interaction and layout

- **Tap targets.** At least 44×44 px.
- **Focus.** A visible 3 px accent focus ring, offset so it shows on every background.
- **Skip link.** A skip link is the first focusable element.
- **Fields.** Labels sit above fields and stay visible. Placeholders show format only.
- **States.** Every control has hover, pressed, focus-visible, disabled and loading states.
- **Width.** No horizontal scroll at 390 px; Playwright runs on a Pixel 7 viewport.

### Motion

- **Site.** Reveals take 360 ms and move 12 px.
- **Player.** Slide changes take 240 ms and move 16 px. Count-ups only animate numbers already on screen.
- **Reduced motion.** With `prefers-reduced-motion`, every duration is 0 and nothing moves. Content is never hidden behind an animation.

## Slides (Flyer Carousel)

- **One kind per slide.** Every slide is a different kind:
  - intro (the period, huge);
  - posts (a dot grid of envelopes);
  - words (stacked books);
  - reading (a sum on a receipt);
  - busiest month (bars);
  - rhythm (weekday dots);
  - longest post (a quote card);
  - topics (a ranked list);
  - standout post;
  - audio;
  - subscribers (private);
  - "things we noticed";
  - personality;
  - summary receipt.

  A slide appears only when its numbers exist.
- **Ground and colour.** One flat, vibrant ground per slide, no gradients. Text is ink (`#101216`) or paper (`#ffffff`), whichever contrasts more with the ground. One graphic accent per ground, never used for text.
- **Brand colour.** A publication's own brand colour is used for the intro when Substack exposes one and it carries text at 4.5:1 or better.
- **Type and shape.** Big type: headlines 84 to 100 px and stats up to 380 px on a 1080 px canvas, auto-fitted, never shrunk below a minimum. Margins are 72 px. Corners are square.
- **Footer.** Every slide has the Subwrapped mark, the site host at centre, and "Swipe →" on all but the last. Each slide also carries a small footnote saying where its number came from and any assumption (238 words a minute, 90,000-word novel).

### Grounds

| Ground | Hex | Text | Ratio |
| --- | --- | --- | --- |
| Cobalt | `#1f3fd8` | paper | 7.6:1 |
| Lemon | `#ffd43b` | ink | 13.2:1 |
| Signal red | `#c8231b` | paper | 5.7:1 |
| Night | `#14213d` | paper | 16.0:1 |
| Tangerine | `#ff7a1a` | ink | 7.2:1 |
| Sky | `#3ab4f2` | ink | 8.0:1 |
| Mint | `#087a52` | paper | 5.4:1 |
| Violet | `#5a2bd6` | paper | 7.6:1 |
| Pink | `#ff5fa2` | ink | 6.6:1 |
| Lime | `#b6f03c` | ink | 13.9:1 |
| Paper | `#f1f4f7` | ink | 17.0:1 |

### Posty

The recurring character is an envelope with legs. It is drawn in SVG as flat ink line art with one accent, in `src/components/slides/Posty.tsx`.

- **Poses:** wave, cheer, sit, read, listen, proud, think.
- **Props:** bow, headphones, glasses, pen.

Each slide picks a pose that fits it: wrapped in a bow on the intro, reading glasses for The Deep Diver, headphones for The Broadcaster. Posty is never a mascot for Substack, and the site doesn't use Substack's logo or colours.

### Formats

One component (`SlideCanvas`) renders every slide in the browser and as a PNG through Satori:

| Format | Size | For |
| --- | --- | --- |
| Story | 1080×1920 | Instagram and other stories |
| Portrait | 1080×1350 | Feed posts |
| Square | 1080×1080 | Feed posts, LinkedIn |
| Landscape | 1200×630 | Link previews and Open Graph |

Square and portrait cards trim secondary lines (for example, the summary receipt shows 6 rows instead of 11) rather than shrinking type.

### Accessibility in the player

- **Screen readers.** Each slide is an image with full alt text built from its headline, statistic and support line.
- **Controls.** Previous and next are buttons. Arrow keys, Page Up and Page Down, space (Shift+space to go back), and Home and End all work.
- **Progress.** The progress segments are buttons labelled with the slide number and headline, for example "Slide 3 of 12: A whole lot of words."
- **Charts.** Summary charts have a screen-reader table beside them.
