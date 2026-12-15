import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { db } from "@/lib/db";
import { moderatePost, resolveReport } from "../actions";
import { disciplineName } from "@/lib/constants";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Admin · Moderation" };

export default async function Moderation() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const held = db.prepare("SELECT p.id, p.title, p.discipline, p.created_at, p.task, u.name, u.email FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.status = 'pending' ORDER BY p.created_at").all() as { id: string; title: string; discipline: string; created_at: string; task: string; name: string | null; email: string }[];
  const reports = db.prepare(`SELECT r.id, r.target_type, r.target_id, r.reason, r.created_at,
      CASE r.target_type WHEN 'post' THEN (SELECT title FROM posts WHERE id = r.target_id) ELSE (SELECT body FROM comments WHERE id = r.target_id) END AS content,
      CASE r.target_type WHEN 'post' THEN r.target_id ELSE (SELECT post_id FROM comments WHERE id = r.target_id) END AS post_id,
      (SELECT COUNT(*) FROM reports r2 WHERE r2.target_id = r.target_id AND r2.status = 'open') AS n
    FROM reports r WHERE r.status = 'open' GROUP BY r.target_type, r.target_id ORDER BY n DESC, r.created_at`).all() as { id: number; target_type: string; target_id: string; reason: string; created_at: string; content: string | null; post_id: string; n: number }[];
  return (
    <div>
      <h1>Moderation</h1>
      <div className="card">
        <h2>Posts held for approval ({held.length})</h2>
        <p className="small muted">A new account&apos;s first 2 posts wait here. Check for promotion, undisclosed affiliation and proprietary, client or export-controlled information.</p>
        {held.length === 0 ? <p className="muted">Nothing waiting.</p> : held.map((p) => (
          <div key={p.id} style={{ borderBottom: "1px solid var(--border)", padding: "10px 0" }}>
            <div className="spread"><Link href={`/library/${p.id}`}><strong>{p.title}</strong></Link>
              <div className="row"><form action={moderatePost.bind(null, p.id, "approve")}><button className="btn btn-small btn-primary">Approve</button></form><form action={moderatePost.bind(null, p.id, "remove")}><button className="btn btn-small btn-danger">Reject</button></form></div></div>
            <div className="small muted">{p.name || p.email} · {disciplineName(p.discipline)} · {fmtDate(p.created_at)}</div>
            <p className="small">{p.task.slice(0, 240)}</p>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Reported content ({reports.length})</h2>
        {reports.length === 0 ? <p className="muted">No open reports.</p> : reports.map((r) => (
          <div key={r.id} style={{ borderBottom: "1px solid var(--border)", padding: "10px 0" }}>
            <div className="spread"><span>{r.target_type} · {r.n} report{r.n > 1 ? "s" : ""} · <Link href={`/library/${r.post_id}`}>open</Link></span>
              <div className="row"><form action={resolveReport.bind(null, r.id, true)}><button className="btn btn-small btn-danger">Remove content</button></form><form action={resolveReport.bind(null, r.id, false)}><button className="btn btn-small">Dismiss</button></form></div></div>
            <p className="small">&quot;{(r.content || "(deleted)").slice(0, 240)}&quot;</p><p className="small muted">Reason: {r.reason}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
