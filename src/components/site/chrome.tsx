import Link from "next/link";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-[1.35rem] font-extrabold tracking-tight ${className}`}>
      <svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true">
        <rect x="1.5" y="1.5" width="27" height="19" rx="2" fill="#ffd43b" stroke="currentColor" strokeWidth="3" />
        <path d="M3 3 L15 12 L27 3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      Subwrapped
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-bg">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label="Subwrapped home">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 text-[0.95rem] font-medium">
          <Link href="/faq" className="inline-flex min-h-11 items-center px-3 hover:underline">
            FAQ
          </Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center px-3 hover:underline">
            Privacy
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 text-[0.95rem] text-muted sm:grid-cols-[1fr_auto]">
        <div className="max-w-xl">
          <Wordmark className="text-ink" />
          <p className="mt-3">
            Subwrapped is an independent project. It is not affiliated with, endorsed by or sponsored by Substack. It only reads what your publication already shows the public.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1 sm:flex-col">
          <Link href="/faq" className="inline-flex min-h-11 items-center hover:underline sm:min-h-0">
            FAQ
          </Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:underline sm:min-h-0">
            Privacy
          </Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center hover:underline sm:min-h-0">
            Terms
          </Link>
        </nav>
      </div>
    </footer>
  );
}
