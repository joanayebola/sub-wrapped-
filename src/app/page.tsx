import Link from "next/link";
import { Preview } from "@/components/landing/Preview";
import { UrlForm } from "@/components/landing/UrlForm";
import { h1, h2 } from "@/components/site/ui";
import { FAQ } from "@/content/faq";
import { SAMPLE_PUBLICATION, sampleSlides } from "@/lib/demo/sample";
import { appHost } from "@/lib/site";

export default function Home() {
  const slides = sampleSlides();
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-12 pb-14 sm:pt-20">
        <h1 className={`${h1} max-w-3xl`}>
          Your year on Substack, <span className="underline decoration-[#ffd43b] decoration-[0.32em] underline-offset-[-0.14em] [text-decoration-skip-ink:none]">told back to you</span>.
        </h1>
        <p className="mt-5 max-w-2xl text-[1.15rem] text-muted">
          Paste your publication&apos;s address. Subwrapped reads your public archive and turns it into a short story you can flick through and share: how much you wrote, when you wrote it, what readers liked.
        </p>
        <div className="mt-8">
          <UrlForm />
        </div>
        <p className="mt-4 text-[0.95rem] text-muted">Free. No account. Real numbers from your archive, each one labelled with where it came from.</p>
      </section>

      <section aria-labelledby="preview-h" className="mx-auto max-w-6xl px-5">
        <h2 id="preview-h" className={h2}>
          What you get
        </h2>
        <p className="mt-2 mb-6 max-w-2xl text-muted">
          A dozen or so slides, each about one thing, ending with a one-page summary. These are an illustration: {SAMPLE_PUBLICATION} is made up, and so are its numbers.
        </p>
        <Preview slides={slides} publicationName={SAMPLE_PUBLICATION} siteHost={appHost()} />
      </section>

      <section aria-labelledby="how-h" className="mx-auto mt-20 max-w-6xl px-5">
        <h2 id="how-h" className={h2}>
          How it works
        </h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-3">
          <div>
            <h3 className="text-[1.15rem] font-bold">Paste a link</h3>
            <p className="mt-1 text-muted">Your publication, a custom domain or one of your posts. We check it&apos;s a public Substack and show you what we found before going further.</p>
          </div>
          <div>
            <h3 className="text-[1.15rem] font-bold">We read the archive</h3>
            <p className="mt-1 text-muted">Page by page, the way a visitor would. You can watch it happen. Big archives take a minute; nothing is made up while you wait.</p>
          </div>
          <div>
            <h3 className="text-[1.15rem] font-bold">Watch, download, share</h3>
            <p className="mt-1 text-muted">Tap through your Wrapped, save any slide as an image sized for stories or posts, or make a public link with just the slides you choose.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="privacy-h" className="mx-auto mt-20 max-w-6xl px-5">
        <div className="grid gap-6 border-y-2 border-ink py-10 sm:grid-cols-[1fr_2fr]">
          <h2 id="privacy-h" className={h2}>
            What we don&apos;t do
          </h2>
          <ul className="grid gap-3 text-[1.05rem]">
            <li>We never ask for your Substack password or login.</li>
            <li>We don&apos;t read paywalled posts. Paid posts are counted from their public archive entry only.</li>
            <li>We don&apos;t keep your posts&apos; text, only titles, dates and counts.</li>
            <li>If you upload a subscriber export, we keep monthly totals and throw the email addresses away.</li>
            <li>
              Nothing is public until you make a share link, and you can revoke it. <Link href="/privacy" className="underline underline-offset-4">Read the privacy notice</Link>.
            </li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="faq-h" className="mx-auto mt-20 max-w-3xl px-5">
        <h2 id="faq-h" className={h2}>
          Questions
        </h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {FAQ.slice(0, 5).map((f) => (
            <details key={f.q} className="group py-1">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {f.q}
                <span aria-hidden="true" className="text-[1.4rem] leading-none transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <div className="pb-4 text-muted">
                {f.a.map((p) => (
                  <p key={p} className="mt-2">
                    {p}
                  </p>
                ))}
              </div>
            </details>
          ))}
        </div>
        <p className="mt-4">
          <Link href="/faq" className="font-semibold underline underline-offset-4">
            All questions
          </Link>
        </p>
      </section>
    </>
  );
}
