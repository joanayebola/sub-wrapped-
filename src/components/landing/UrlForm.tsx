"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { btn, field } from "@/components/site/ui";
import { trackClient } from "@/lib/events/client";

export function UrlForm({ autoFocus = false, track = true }: { autoFocus?: boolean; track?: boolean }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (track) trackClient("landing_view");
  }, [track]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!v) {
      setError("Paste your publication's address, like yourname.substack.com.");
      return;
    }
    if (v.length > 300) {
      setError("That address is too long.");
      return;
    }
    setError(null);
    trackClient("url_submitted");
    router.push(`/generate?url=${encodeURIComponent(v)}`);
  }

  return (
    <form onSubmit={submit} noValidate className="w-full max-w-xl">
      <label htmlFor={id} className="mb-2 block font-semibold">
        Your Substack address
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={id}
          name="url"
          type="text"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          placeholder="yourname.substack.com"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint${error ? ` ${id}-err` : ""}`}
          className={field}
        />
        <button type="submit" className={`${btn.primary} shrink-0`}>
          Make my Wrapped
        </button>
      </div>
      <p id={`${id}-hint`} className="mt-2 text-[0.95rem] text-muted">
        A publication link, a custom domain, a post link or an @handle all work. No password needed.
      </p>
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-2 font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
