import "server-only";
import { safeFetch } from "@/lib/security/safe-fetch";

const IMAGE_HOSTS = new Set(["substackcdn.com", "substack-post-media.s3.amazonaws.com", "bucketeer-e05bbc84-baa3-437e-9518-adb32be77984.s3.amazonaws.com"]);
const logoCache = new Map<string, string | null>();

/**
 * Fetches a publication logo through the SSRF-safe client (Substack image
 * hosts only, images only, 2 MB cap) and inlines it, so the renderer never
 * fetches arbitrary URLs itself. Failures fall back to no logo. Pages
 * use it too, so visitors' browsers never contact Substack's CDN directly.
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
  // Failures are not cached, so a transient error does not hide the logo for good.
  if (result) logoCache.set(url, result);
  return result;
}

