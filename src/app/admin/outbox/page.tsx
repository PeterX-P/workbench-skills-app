import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
export const metadata = { title: "Admin · Email outbox" };
export default async function Outbox() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const rows = db.prepare("SELECT * FROM email_outbox ORDER BY id DESC LIMIT 100").all() as { id: number; to_email: string; kind: string; subject: string; body: string; status: string; created_at: string }[];
  return (
    <div>
      <h1>Email outbox</h1>
      <p className="small muted">Last 100 emails. Without SMTP configured, emails are logged here instead of sent. Cron endpoints: POST /api/cron/weekly (weekly) and POST /api/cron/review-reminders (hourly), with header Authorization: Bearer CRON_SECRET.</p>
      {rows.map((r) => (
        <details key={r.id} className="card"><summary><strong>{r.subject}</strong> <span className="small muted">· {r.kind} · {r.to_email} · {r.status} · {r.created_at.slice(0, 16).replace("T", " ")}</span></summary><pre style={{ whiteSpace: "pre-wrap" }}>{r.body}</pre></details>
      ))}
      {!rows.length && <div className="card empty"><p>No emails yet.</p></div>}
    </div>
  );
}
