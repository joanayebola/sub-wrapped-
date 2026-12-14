/** Product analytics events. Mirrors the CHECK constraint on product_events.name. */
export const EVENT_NAMES = [
  "landing_view",
  "url_submitted",
  "discovery_succeeded",
  "discovery_failed",
  "generation_started",
  "generation_completed",
  "generation_failed",
  "wrapped_viewed",
  "slide_viewed",
  "wrapped_completed",
  "card_downloaded",
  "share_link_created",
  "share_link_revoked",
  "public_wrapped_viewed",
  "import_started",
  "import_completed",
  "report_deleted",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

/** Events the browser may send. Server-side events (discovery, generation) are recorded by the server. */
export const CLIENT_EVENTS: EventName[] = [
  "landing_view",
  "url_submitted",
  "wrapped_viewed",
  "slide_viewed",
  "wrapped_completed",
  "card_downloaded",
  "public_wrapped_viewed",
  "import_started",
];
