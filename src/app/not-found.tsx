import Link from "next/link";
import { btn, h1 } from "@/components/site/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-16">
      <h1 className={h1}>Nothing here</h1>
      <p className="mt-4 text-[1.1rem]">
        This page doesn&apos;t exist, or it isn&apos;t yours to see. Reports belong to the browser that made them, and share links stop working when they&apos;re revoked.
      </p>
      <Link href="/" className={`${btn.primary} mt-8`}>
        Make a Wrapped
      </Link>
    </div>
  );
}
