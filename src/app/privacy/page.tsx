import type { Metadata } from "next";
import { h1 } from "@/components/site/ui";

export const metadata: Metadata = { title: "Privacy", description: "What Subwrapped collects, why, and how to delete it." };

export default function PrivacyPage() {
  return (
    <div className="prose-sw mx-auto max-w-3xl px-5 pt-10 sm:pt-16">
      <h1 className={h1}>Privacy</h1>
      <p>Short version: we read what your publication already shows the public, keep only what we need to draw your Wrapped, and let you delete it.</p>

      <h2>What we read</h2>
      <ul>
        <li>Your publication&apos;s public home page (name, logo, author, when it started).</li>
        <li>Your public archive: for each post, its title, subtitle, date, type, audience setting, tags, bylines, Substack&apos;s word count, and the public like, comment and restack counts.</li>
      </ul>
      <p>We never ask for or use your Substack password, login cookies or account. We don&apos;t read paywalled text. We don&apos;t store the body of any post.</p>

      <h2>What we store</h2>
      <ul>
        <li>The post details listed above, so a report can be rebuilt without reading the archive again. Re-reads refresh them.</li>
        <li>Your report: the numbers, slides and the notes on where each number came from.</li>
        <li>A random browser key, as a cookie, that marks you as the owner of your reports. We store only a one-way hash of it. There are no accounts.</li>
        <li>Share links you create, with a frozen copy of only the slides you picked.</li>
        <li>Basic product events (for example &ldquo;report generated&rdquo; or &ldquo;share link opened&rdquo;) with a random per-browser id. No names, emails or subscriber numbers go into these.</li>
        <li>Rate limiting uses a keyed hash of your IP address that is deleted within two days. We don&apos;t store raw IP addresses.</li>
      </ul>

      <h2>Subscriber uploads</h2>
      <p>
        If you upload a subscriber export, we process it in memory. Email addresses are used only to remove duplicates while counting, then discarded. We keep monthly totals (how many people joined each month, how many pay) attached to your report. We don&apos;t keep the file or any email address. Subscriber numbers are private: they appear on a share link only if you tick the box to include them. They are never sent to any third party, including AI services.
      </p>

      <h2>Sharing</h2>
      <p>Nothing is public until you create a share link. A link shows only the slides you chose, as they were when you made it, never the full report or your upload. Revoking a link deletes its copy and it stops working at once. Shared images may be cached by apps you post them to for a short time after.</p>

      <h2>Deleting</h2>
      <ul>
        <li>On a report&apos;s Summary page, &ldquo;Delete this report&rdquo; removes the report, any subscriber totals and every share link.</li>
        <li>On the Add subscribers page you can delete subscriber totals on their own.</li>
        <li>Reports, their subscriber totals and their share links are deleted automatically 180 days after the report was made. Cached post details for a publication are cleared after 30 days without use. Product events are kept for up to 400 days.</li>
      </ul>

      <h2>Who we share with</h2>
      <p>No one, except the infrastructure that runs the site: hosting (Vercel) and the database (Supabase). We don&apos;t sell data or use advertising trackers.</p>

      <h2>Not Substack</h2>
      <p>Subwrapped is independent and not affiliated with Substack. Substack&apos;s own privacy policy covers your use of Substack.</p>
    </div>
  );
}
