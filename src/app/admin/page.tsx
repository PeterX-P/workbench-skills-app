import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { db } from "@/lib/db";
import { LIVE } from "@/lib/content";
import { currentDraftRelease } from "@/lib/releases";

export const metadata = { title: "Admin" };
const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;

export default async function AdminHome() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const draft = currentDraftRelease();
  const stats = [
    ["Live test questions", n(`SELECT COUNT(*) n FROM questions WHERE ${LIVE}`)],
    ["Live lessons", n(`SELECT COUNT(*) n FROM lessons WHERE ${LIVE}`)],
    ["Waiting for review", n("SELECT (SELECT COUNT(*) FROM questions WHERE needs_review = 1 AND status != 'retired') + (SELECT COUNT(*) FROM lessons WHERE needs_review = 1 AND status != 'retired') + (SELECT COUNT(*) FROM changelog_posts WHERE needs_review = 1) n")],
    ["Posts held for approval", n("SELECT COUNT(*) n FROM posts WHERE status = 'pending'")],
    ["Open reports", n("SELECT COUNT(*) n FROM reports WHERE status = 'open'")],
    ["Users", n("SELECT COUNT(*) n FROM users")],
  ];
  return (
    <div>
      <h1>Admin</h1>
      <div className="grid2">{stats.map(([l, v]) => <div key={l} className="card"><div className="step-label">{l}</div><div className="hero-score" style={{ fontSize: "2rem" }}>{v}</div></div>)}</div>
      <p>Current draft release: <Link href={`/admin/releases/${draft.id}`}>{draft.title}</Link></p>
    </div>
  );
}
