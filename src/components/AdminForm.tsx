"use client";
import { useActionState } from "react";
import type { AdminState } from "@/app/admin/actions";

/** Wraps an admin server action form and shows its result, errors and warnings. */
export default function AdminForm({ action, children, submitLabel = "Save", className = "card" }: { action: (s: AdminState, f: FormData) => Promise<AdminState>; children: React.ReactNode; submitLabel?: string; className?: string }) {
  const [state, run, pending] = useActionState<AdminState, FormData>(action, null);
  return (
    <form action={run} className={className}>
      {children}
      {state?.error && <div className="notice bad" style={{ whiteSpace: "pre-wrap" }}>{state.error}</div>}
      {state?.ok && <div className="notice good">{state.ok}</div>}
      {state?.warnings?.map((w, i) => <div key={i} className="notice warn small">{w}</div>)}
      <button className="btn btn-primary" disabled={pending} style={{ marginTop: 12 }}>{pending ? "Working…" : submitLabel}</button>
    </form>
  );
}
