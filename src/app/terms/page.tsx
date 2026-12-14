import type { Metadata } from "next";
import { h1 } from "@/components/site/ui";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <div className="prose-sw mx-auto max-w-3xl px-5 pt-10 sm:pt-16">
      <h1 className={h1}>Terms</h1>
      <p>By using Subwrapped you agree to these terms. They&apos;re short on purpose.</p>
      <h2>The service</h2>
      <p>Subwrapped is a free, independent tool that summarises publicly available information about Substack publications. It is not affiliated with, endorsed by or sponsored by Substack. Substack is a trademark of its owner.</p>
      <h2>Use it fairly</h2>
      <ul>
        <li>Make Wrapped reports for your own publication, or for publications whose public archive you&apos;re happy to summarise for personal use.</li>
        <li>Upload only subscriber exports you are entitled to process, for your own publication.</li>
        <li>Don&apos;t try to overload the service, get around its limits, or use it to reach anything other than public Substack pages.</li>
        <li>Don&apos;t present someone else&apos;s Wrapped as your own or share it in a way that misleads.</li>
      </ul>
      <h2>Accuracy</h2>
      <p>We work hard to make the numbers right and to say where each one comes from, but they depend on what Substack shows publicly at the time. Estimates are labelled as estimates. The service is provided as is, without warranty. Don&apos;t rely on it for anything important, like financial decisions.</p>
      <h2>Your content</h2>
      <p>Your posts and publication remain yours. Images we generate for you are yours to share. You give us permission to process your public archive and any upload in order to provide the service.</p>
      <h2>Changes and availability</h2>
      <p>We may change or stop the service, and update these terms. Material changes will be noted on this page.</p>
    </div>
  );
}
