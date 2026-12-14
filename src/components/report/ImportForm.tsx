"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { btn, card } from "@/components/site/ui";
import { trackClient } from "@/lib/events/client";
import { formatInt } from "@/lib/format";

interface Preview {
  subscribers: number;
  paid: number;
  joinedByMonth: Record<string, number>;
  duplicates: number;
  skipped: number;
  warnings: string[];
  columns: string[];
}

const MAX = 15 * 1024 * 1024;

export function ImportForm({ reportId, hasImport, currentSubscribers }: { reportId: string; hasImport: boolean; currentSubscribers: number | null }) {
  const router = useRouter();
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<null | "preview" | "apply" | "remove">(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // A file chosen before the page finished loading doesn't fire onChange; pick it up here.
  useEffect(() => {
    const f = inputRef.current?.files?.[0];
    if (f) pick(f);
  }, []);

  async function send(mode: "preview" | "apply") {
    if (!file) return;
    setBusy(mode);
    setError(null);
    const form = new FormData();
    form.set("file", file);
    form.set("mode", mode);
    if (mode === "preview") trackClient("import_started", { reportId });
    try {
      const res = await fetch(`/api/reports/${reportId}/import`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "We couldn't read that file.");
      setPreview(data.preview);
      if (mode === "apply") {
        setDone("Added. Your Wrapped now includes subscriber slides, marked private.");
        setFile(null);
        setPreview(null);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't read that file.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("remove");
    setError(null);
    const res = await fetch(`/api/reports/${reportId}/import`, { method: "DELETE" });
    setBusy(null);
    if (res.ok) {
      setDone("Subscriber data deleted. Your Wrapped is back to public data only.");
      router.refresh();
    } else setError("Couldn't delete it. Try again.");
  }

  function pick(f: File | null) {
    setPreview(null);
    setDone(null);
    setError(null);
    if (f && f.size > MAX) {
      setError("That file is larger than 15 MB.");
      setFile(null);
      return;
    }
    setFile(f);
  }

  const months = preview ? Object.entries(preview.joinedByMonth).sort(([a], [b]) => a.localeCompare(b)).slice(-12) : [];

  return (
    <div className="grid gap-6">
      {hasImport ? (
        <div className={`${card} p-5`}>
          <p className="font-semibold">Subscriber data is included{currentSubscribers !== null ? `: ${formatInt(currentSubscribers)} subscribers` : ""}.</p>
          <p className="mt-1 text-muted">Upload a newer export to replace it, or delete it.</p>
          <button type="button" className={`${btn.danger} mt-3`} onClick={remove} disabled={busy !== null}>
            {busy === "remove" ? "Deleting…" : "Delete subscriber data"}
          </button>
        </div>
      ) : null}

      <div>
        <label htmlFor={id} className="mb-2 block font-semibold">
          Subscriber CSV
        </label>
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
          className="block w-full text-[1rem] file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-sm file:border-2 file:border-ink file:bg-surface file:px-4 file:font-semibold"
        />
        <p className="mt-1 text-[0.95rem] text-muted">CSV only, up to 15 MB.</p>
      </div>

      {file && !preview ? (
        <button type="button" className={btn.primary} onClick={() => send("preview")} disabled={busy !== null}>
          {busy === "preview" ? "Reading…" : "Check the file"}
        </button>
      ) : null}

      {preview ? (
        <div className={`${card} p-5`}>
          <p className="font-semibold">Here&apos;s what we found. Nothing is saved yet.</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
            <dt className="text-muted">Subscribers</dt>
            <dd className="m-0 font-semibold">{formatInt(preview.subscribers)}</dd>
            <dt className="text-muted">Paying</dt>
            <dd className="m-0 font-semibold">{formatInt(preview.paid)}</dd>
            <dt className="text-muted">Duplicates ignored</dt>
            <dd className="m-0">{formatInt(preview.duplicates)}</dd>
            <dt className="text-muted">Rows skipped</dt>
            <dd className="m-0">{formatInt(preview.skipped)}</dd>
          </dl>
          {months.length ? (
            <p className="mt-3 text-[0.95rem] text-muted">
              Latest sign-up months: {months.map(([k, v]) => `${k} (${formatInt(v)})`).join(", ")}.
            </p>
          ) : null}
          {preview.warnings.length ? (
            <ul className="mt-3 grid list-disc gap-1 pl-5 text-[0.95rem]">
              {preview.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={btn.primary} onClick={() => send("apply")} disabled={busy !== null}>
              {busy === "apply" ? "Adding…" : "Add to my Wrapped"}
            </button>
            <button type="button" className={btn.quiet} onClick={() => pick(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="font-semibold text-danger">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="font-semibold text-ok">
          {done}
        </p>
      ) : null}
    </div>
  );
}
