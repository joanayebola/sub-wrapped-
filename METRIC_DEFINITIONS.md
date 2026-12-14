# Metric definitions

Every statistic Subwrapped shows is defined here. The code lives in `src/lib/analytics/` and every metric carries the same provenance on the summary page.

## Rules that apply to every metric

- **Provenance.** Each metric records its `source` (Substack archive, Substack publication data, subscriber import, or derived), a plain-language `method`, the `period`, whether it is `exact` or `estimated`, whether the underlying dataset was `complete`, whether it is `shareable`, and whether it is `sensitive`.
- **Unavailable is not zero.** If a value can't be worked out, its status is `unavailable` and its value is `null`. It is shown as unavailable, and slides that need it are left out. A real zero (for example no posts in a month) is shown as 0.
- **Partial.** If the archive crawl did not reach the start of the period, or some posts were missing a field, the metric is `partial` and says what is missing. A partial report is labelled as partial everywhere it appears.
- **Period and timezone.** Periods are a calendar year (`2026`), quarter (`2026-Q3`) or month (`2026-07`). Posts are placed in the period by their publish time in the timezone the writer confirmed. A period still in progress is labelled "so far", and rates use the time elapsed, not the whole period.
- **What counts as a post.** Newsletter, podcast and video posts. Discussion threads are excluded from every count. Posts are deduplicated by Substack's post id.
- **Public counts.** Likes, comments and restacks are public counts at generation time. They change later and do not measure readership.

## Publishing

| Id | Shown as | Definition | Exactness |
| --- | --- | --- | --- |
| `posts.total` | Posts published | Newsletter, podcast and video posts in the period | Exact |
| `posts.by_type` | Post types | Posts by Substack type (`newsletter`, `podcast`, `video`, `thread`, other) | Exact |
| `posts.by_audience` | Who could read | Public, free subscribers only, paid only (founding counted as paid) | Exact |
| `posts.by_month` / `by_weekday` / `by_hour` | Charts | Posts per month, weekday (Monday first) and hour, in the writer's timezone. Scheduled posts count at their scheduled time | Exact |
| `posts.top_month` | Busiest month | Month with the most posts. Ties go to the earliest month and are flagged as a tie. Needs a period longer than a month | Exact |
| `posts.active_months` | Months with a post | Months with at least one post, out of months elapsed | Exact |
| `posts.top_weekday`, `posts.top_hour` | Favourite day, hour | Weekday or hour with the most posts, and its share of posts. Ties are flagged and the slide falls back to another stat | Exact |
| `posts.per_week` | Posts per week | Posts divided by weeks elapsed in the period | Exact |
| `posts.active_days` | Days you published | Distinct local dates with a post | Exact |
| `posts.first`, `posts.latest` | First and latest post | Earliest and most recent post in the period | Exact |
| `streak.weeks` | Longest weekly streak | Longest run of consecutive Monday-to-Sunday weeks with at least one post | Exact |
| `streak.days` | Longest daily streak | Longest run of consecutive days with a post | Exact |
| `posts.half_rates` | Trend insight | Posts per day in the first and second half of the elapsed period. Needs 10 posts and 120 days | Derived |

## Words

Words come from Substack's own `wordcount`, which covers the whole post including paywalled sections (verified in DATA_SOURCES.md). Subwrapped never reads paywalled text.

- **Written posts only.** Podcast and video word counts include transcripts, so they are excluded from word metrics.
- **Missing counts.** A written post with no `wordcount` is excluded, and the metric is marked partial with the number excluded.
- **Zero counts.** Some paid posts report 0 words. These are kept as reported (they count towards the post count and add 0 words). `words.shortest` skips zeros.

| Id | Shown as | Definition | Exactness |
| --- | --- | --- | --- |
| `words.total` | Words published | Sum of reported word counts of written posts | Exact as reported by Substack |
| `words.written_posts` | | Number of written posts | Exact |
| `words.average` | Average post | Mean word count per written post | Exact |
| `words.median` | Typical post | Median word count per written post | Exact |
| `words.longest`, `words.shortest` | Longest, shortest post | Highest and lowest non-zero word count | Exact |
| `words.reading_minutes` | Time to read everything | `words.total ÷ 238`. 238 words a minute is a commonly cited average adult silent reading speed. How long one person would take to read everything, not time readers spent | **Estimated** |
| `words.gated_share` | Words behind a paywall | Share of words in posts limited to subscribers or paid subscribers | Exact |
| Novel comparison (slide) | "About N novels" | `words.total ÷ 90,000`, a typical novel length, rounded. Used at 45,000 words or more; from 5,000 to 45,000 words the comparison is to 5,000-word magazine features; below that there is no comparison. The assumption is printed on the slide | **Estimated** |

## Audio

| Id | Definition | Exactness |
| --- | --- | --- |
| `audio.episodes` | Podcast and video posts with a reported duration | Exact |
| `audio.minutes` | Sum of reported `podcast_duration` | Exact as reported |

Some publications with a podcast (for example Lenny's Newsletter) don't list episodes in the public archive. Then no audio slide appears; it is not shown as zero.

## Readers (public counts)

| Id | Definition |
| --- | --- |
| `engagement.likes`, `engagement.comments`, `engagement.restacks` | Sums of public counts on posts in the period, at generation time |
| `engagement.most_liked`, `engagement.most_commented` | Post with the highest count. Unavailable if every post has 0 |

## Topics and people

- **Topics** (`topics.top`), method chosen per publication and stated on the slide:
  1. **Publisher tags**, when at least 30% of posts are tagged and three or more subject tags appear on two or more posts each. Format tags such as "podcast", "links" or "roundup" are ignored.
  2. Otherwise **headline keywords**: recurring words and two-word phrases from titles and subtitles, counted by how many posts use them (at least two), after removing stop words and the publication's own name.
  3. Otherwise no topics, and no topics slide.
- **Headline words** (`topics.headline_words`) are the most-used single words, used on the topics slide.
- **Contributors:** `contributors.count` counts distinct bylines in the period; `contributors.top` ranks bylines by number of posts.
- **Anniversary:** `publication.anniversary` comes from the publication's creation date (or first post date) in Substack's public publication data. It notes whether the publication launched in the period or had an anniversary in it.
- **Coverage:** `data.coverage` records whether the archive was read back to the start of the period, items skipped, and how much of the period has passed. It is always present.

## Subscribers (private, from an uploaded export)

These come only from a Substack subscriber CSV the owner uploads on `/wrapped/[id]/enhance`. They are `sensitive`, kept out of share links by default, and stored only as aggregates (see SECURITY.md).

- **Required columns:** `email` and `created_at`.
- **Optional columns:** `active_subscription`, `email_disabled`, and a plan column (`type`, `plan` or `subscription_type`).
- **Processing:** rows are deduplicated by email, then emails are discarded. Rows for addresses pending deletion (`@deletion-request.substack.com`) are skipped.

| Id | Definition | Exactness |
| --- | --- | --- |
| `subscribers.current` | Rows in the export | Exact at export time |
| `subscribers.paid_current` | Rows with an active paid subscription | Exact at export time |
| `subscribers.joined_in_period` | Current subscribers whose sign-up date falls in the period. People who joined and later left are not in the export, so this is a lower bound | Exact for that definition |
| `subscribers.by_month`, `subscribers.best_month` | Current subscribers by sign-up month in the period, and the busiest month | Exact |
| `subscribers.growth_pct` | Joined in period ÷ joined before it. Growth among retained subscribers, not net growth. Needs 10 subscribers from before the period | **Estimated** |

**Not calculated, because no verified public source or export exists:** views, open rate, revenue, revenue growth, paid subscriber growth, traffic sources, most-viewed post, and time readers spent reading.

## Insights

Deterministic sentences, each with a threshold, the metrics it reads, and a priority (`src/lib/analytics/insights.ts`). An insight fires only when all of its inputs are available, and every number in its text comes from one of those metrics. Rules:

- top month share (≥15% of ≥6 posts);
- every month active;
- longest vs average post;
- favourite weekday;
- first half vs second half trend;
- novels or features;
- weekly streak;
- paid share or all free;
- audio hours;
- comments;
- favourite hour;
- first year or anniversary;
- subscribers joined and best sign-up month (sensitive).

## Writing personality

For fun, not psychology. A personality needs at least 5 posts; otherwise the slide is left out. Every rule that qualifies gets a score, and the highest score wins (ties break alphabetically by id). The slide and summary show which numbers led to it. Code: `src/lib/analytics/archetype.ts`. A plain-language copy appears on `/faq#personality`.

| Personality | Qualifies when | Score |
| --- | --- | --- |
| The Prolific Publisher | ≥3 posts a week | 0.96 to 1.00 (rises to 10 a week). Ranks first because it is rarest |
| The Deep Diver | Median written post ≥2,500 words and ≥50% of posts written | 0.45 to 1.05 (rises to 7,500 words) |
| The Consistent Creator | Weekly streak ≥12, or ≥60% of elapsed weeks (period of 12+ weeks) | 0.35 to 0.95 |
| The Thought Provoker | ≥10 comments per post and ≥0.35 comments per like | 0.40 to 0.90 |
| The Broadcaster | ≥40% of posts audio or video | 0.30 to 0.90 |
| The Curious Mind | ≥12 posts, ≥5 topics, top topic in ≤20% of posts | 0.45 to 0.75 |
| The Essayist | Median written post 1,200 to 2,499 words and ≥60% written | 0.40 |
| The Dispatcher | Fallback when nothing else qualifies | 0.10 |
