import Link from "next/link";

const TABS = [
  { key: "wrapped", label: "Wrapped", href: (id: string) => `/wrapped/${id}` },
  { key: "summary", label: "Summary", href: (id: string) => `/wrapped/${id}/summary` },
  { key: "enhance", label: "Add subscribers", href: (id: string) => `/wrapped/${id}/enhance` },
  { key: "share", label: "Share", href: (id: string) => `/wrapped/${id}/share` },
] as const;

export function ReportNav({ id, current, title }: { id: string; current: (typeof TABS)[number]["key"]; title: string }) {
  return (
    <div className="border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 px-5 pt-4 sm:flex-row sm:items-end sm:justify-between">
        <p className="truncate font-display text-[1.15rem] font-extrabold">{title}</p>
        <nav aria-label="Report" className="-mx-2 flex overflow-x-auto">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.href(id)}
              aria-current={t.key === current ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center border-b-4 px-2 font-semibold sm:px-3 ${t.key === current ? "border-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
