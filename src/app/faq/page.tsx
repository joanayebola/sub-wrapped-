import type { Metadata } from "next";
import { h1 } from "@/components/site/ui";
import { FAQ } from "@/content/faq";
import { PERSONALITY_RULES } from "@/content/personalities";

export const metadata: Metadata = { title: "Questions", description: "How Subwrapped works, where the numbers come from, and what it never does." };

export default function FaqPage() {
  return (
    <div className="prose-sw mx-auto max-w-3xl px-5 pt-10 sm:pt-16">
      <h1 className={h1}>Questions</h1>
      {FAQ.map((f) => (
        <section key={f.q}>
          <h2>{f.q}</h2>
          {f.a.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
      ))}
      <section id="personality">
        <h2>How is the writing personality picked?</h2>
        <p>
          You need at least five posts in the period. Each personality has a rule below. Every rule that matches gets a score for how strongly it matches, and the highest score wins. Ties go alphabetically. It never looks at what you write about, only how often and how much.
        </p>
        <ul>
          {PERSONALITY_RULES.map((r) => (
            <li key={r.name}>
              <strong>{r.name}:</strong> {r.rule}
            </li>
          ))}
        </ul>
      </section>
      <section id="method">
        <h2>How are the estimates worked out?</h2>
        <ul>
          <li>Reading time assumes 238 words a minute, a commonly cited average for adults reading non-fiction.</li>
          <li>A &ldquo;novel&rdquo; is counted as 90,000 words.</li>
          <li>Topics come from the tags you put on posts. If you rarely tag, we use words and phrases that recur in your titles and subtitles instead.</li>
          <li>Days, hours and months use the timezone you chose. Weeks run Monday to Sunday.</li>
          <li>Likes, comments and restacks are the public counts at the time the report was made. They are not a measure of how many people read a post.</li>
        </ul>
      </section>
    </div>
  );
}
