"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn } from "@/components/site/ui";

export function RegenerateButton({ publicationId, periodId, timezone }: { publicationId: string; periodId: string; timezone: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ publicationId, periodId, timezone }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) router.push(`/generate/${data.jobId}`);
    else {
      setErr(data.error ?? "Couldn't start. Try again shortly.");
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" className={btn.secondary} onClick={go} disabled={busy}>
        {busy ? "Starting…" : "Regenerate from the latest archive"}
      </button>
      {err ? (
        <p role="alert" className="mt-2 font-semibold text-danger">
          {err}
        </p>
      ) : null}
    </div>
  );
}

export function DeleteReportButton({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function del() {
    setBusy(true);
    const res = await fetch(`/api/reports/${reportId}`, { method: "DELETE" });
    if (res.ok) {
      router.replace("/?deleted=1");
      router.refresh();
    } else {
      setErr("Couldn't delete it. Try again.");
      setBusy(false);
    }
  }
  if (!confirming) {
    return (
      <button type="button" className={btn.danger} onClick={() => setConfirming(true)}>
        Delete this report
      </button>
    );
  }
  return (
    <div className="border-2 border-danger p-4" role="alertdialog" aria-labelledby="del-q">
      <p id="del-q" className="font-semibold">
        Delete the report, any subscriber data you added, and every share link? This can&apos;t be undone.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className={btn.danger} onClick={del} disabled={busy} autoFocus>
          {busy ? "Deleting…" : "Yes, delete everything"}
        </button>
        <button type="button" className={btn.quiet} onClick={() => setConfirming(false)}>
          Keep it
        </button>
      </div>
      {err ? (
        <p role="alert" className="mt-2 font-semibold text-danger">
          {err}
        </p>
      ) : null}
    </div>
  );
}
