/** FAQ entries. Shared by the landing page (first few) and /faq. Plain text answers. */
export const FAQ: Array<{ q: string; a: string[] }> = [
  {
    q: "Is Subwrapped made by Substack?",
    a: ["No. Subwrapped is an independent project and is not affiliated with, endorsed by or sponsored by Substack."],
  },
  {
    q: "Do I need to log in or give you my password?",
    a: [
      "No. Subwrapped reads the same public archive anyone can see on your publication's website. We never ask for your Substack password, login cookies or account access, and you don't need a Subwrapped account.",
      "Your reports are tied to this browser with a private cookie. Clear it and you lose access to private reports, though public share links keep working until you revoke them.",
    ],
  },
  {
    q: "Where do the numbers come from?",
    a: [
      "From your publication's public archive: post dates, titles, post types, audience settings, Substack's own word counts, and the like, comment and restack counts Substack shows publicly.",
      "Every number in your Wrapped has a note saying where it came from, whether it is exact or an estimate, and whether the data behind it was complete. Open the summary page to see all of them.",
    ],
  },
  {
    q: "Why don't I see views, open rates or revenue?",
    a: [
      "Substack doesn't publish those, and we don't have a reliable way to read them without your login. Rather than guess, we leave them out.",
      "You can add subscriber growth by uploading the subscriber CSV from your own Substack export. We turn it into monthly totals and discard every email address straight away.",
    ],
  },
  {
    q: "Does it count paid posts?",
    a: [
      "Yes. Paid and subscriber-only posts appear in your public archive with their dates and Substack's word count for the whole post, so they're counted. We never read or store the paywalled text.",
    ],
  },
  {
    q: "Can I make one before the year is over?",
    a: [
      "Yes. Mid-year reports say \"so far\" and show the date the data runs to. You can also pick a single quarter or month, or an earlier year.",
    ],
  },
  {
    q: "What's the writing personality?",
    a: [
      "A bit of fun. It is picked by simple, published rules about how often and how long you write, not by what you believe. The slide lists the reasons it was chosen.",
    ],
  },
  {
    q: "Who can see my Wrapped?",
    a: [
      "Only you, until you create a share link. A share link shows the slides you pick, frozen at that moment. Subscriber numbers stay out unless you tick the box to include them. You can revoke a link at any time, and it stops working straight away.",
    ],
  },
  {
    q: "Something looks wrong. What now?",
    a: [
      "Regenerate the report from the summary page: archives change as posts are edited or unpublished. If the archive couldn't be read completely, the report says so on the first slide and on the summary.",
    ],
  },
];
