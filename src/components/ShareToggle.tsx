"use client";
import { useState, useTransition } from "react";
import { setShareScores } from "@/app/actions";
export default function ShareToggle({ shared, token }: { shared: boolean; token: string }) {
  const [on, setOn] = useState(shared);
  const [pending, start] = useTransition();
  const url = typeof window !== "undefined" ? `${window.location.origin}/share/${token}` : `/share/${token}`;
  return (
    <div className="stack">
      <label className="check"><input type="checkbox" checked={on} disabled={pending} onChange={(e) => { const v = e.target.checked; setOn(v); start(() => setShareScores(v)); }} /> Share my score card with anyone who has the link</label>
      {on && <div className="row"><code style={{ wordBreak: "break-all" }}>{url}</code><button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(url)}>Copy</button></div>}
    </div>
  );
}
