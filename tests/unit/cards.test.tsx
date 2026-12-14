import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FORMATS, type CardFormat } from "@/components/slides/formats";
import { renderSlidePng } from "@/lib/cards/render";
import { parsePeriodId } from "@/lib/config/period";
import { buildReport } from "@/lib/report/build";
import { simonPosts } from "../helpers/fixtures";

const report = buildReport({
  posts: simonPosts(),
  publication: { name: "Simon Willison's Newsletter", createdAt: "2023-05-01T00:00:00Z", firstPostDate: "2023-05-01T00:00:00Z", authorName: "Simon Willison", logoUrl: null, brandColor: null },
  period: parsePeriodId("2026"),
  timeZone: "Europe/London",
  now: new Date("2026-12-14T12:00:00Z"),
  archiveComplete: true,
  skippedItems: 0,
});

const OUT = process.env.CARD_OUT_DIR;

function pngSize(buf: Buffer) {
  expect(buf.subarray(1, 4).toString()).toBe("PNG");
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

describe("card rendering", () => {
  it("builds slides from the real fixture", () => {
    expect(report.slides.length).toBeGreaterThanOrEqual(8);
  });

  for (const format of Object.keys(FORMATS) as CardFormat[]) {
    it(`renders every slide as a ${format} PNG at the exact size`, async () => {
      for (const slide of report.slides) {
        const res = await renderSlidePng({
          slide, slides: report.slides, format, publicationName: "Simon Willison's Newsletter",
          brandColor: null, logoUrl: null, cacheSeconds: 0, filename: "x.png", download: false,
        });
        expect(res.headers.get("content-type")).toBe("image/png");
        const buf = Buffer.from(await res.arrayBuffer());
        expect(pngSize(buf)).toEqual({ w: FORMATS[format].w, h: FORMATS[format].h });
        if (OUT) {
          fs.mkdirSync(OUT, { recursive: true });
          fs.writeFileSync(path.join(OUT, `${format}-${slide.id}.png`), buf);
        }
      }
    }, 120_000);
  }
});
