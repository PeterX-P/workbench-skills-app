"use client";
import { useState, useTransition } from "react";
import { reportContent } from "@/app/library/actions";
export default function ReportButton({ type, id }: { type: "post" | "comment"; id: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  if (done) return <span className="small muted">Reported. Thanks.</span>;
  if (!open) return <button className="linkbtn small" onClick={() => setOpen(true)}>Report</button>;
  return (
    <span className="row small">
      <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What's wrong?" style={{ maxWidth: 220, padding: "4px 8px" }} />
      <button className="btn btn-small" disabled={pending} onClick={() => start(async () => { await reportContent(type, id, reason); setDone(true); })}>Send</button>
      <button className="linkbtn small" onClick={() => setOpen(false)}>Cancel</button>
    </span>
  );
}
