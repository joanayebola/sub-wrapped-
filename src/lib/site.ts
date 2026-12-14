/** Public base URL of this deployment, used for metadata, share links and card footers. */
export function appUrl(): string {
  const raw = process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:3000";
  }
}

export function appHost(): string {
  return new URL(appUrl()).host;
}
