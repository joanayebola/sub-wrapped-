"use client";

import type { EventName } from "./names";

const SESSION_KEY = "sw_session";
const REF_KEY = "sw_ref";

/** A random per-browser id for funnel analysis. Not linked to any person. */
export function sessionId(): string | null {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      id = crypto.randomUUID().replace(/-/g, "");
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Remembers which public Wrapped brought this visitor here (referral attribution). */
export function rememberReferrer(slug: string) {
  try {
    sessionStorage.setItem(REF_KEY, slug);
  } catch {}
}

export function referrer(): string | null {
  try {
    const v = sessionStorage.getItem(REF_KEY);
    return v && /^[a-z0-9-]{6,80}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

export function trackClient(name: EventName, data: { reportId?: string; shareSlug?: string; props?: Record<string, string | number | boolean> } = {}) {
  const body = JSON.stringify({ name, sessionId: sessionId(), referrerSlug: data.shareSlug ?? referrer(), reportId: data.reportId, props: data.props ?? {} });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {}
  fetch("/api/events", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
}
