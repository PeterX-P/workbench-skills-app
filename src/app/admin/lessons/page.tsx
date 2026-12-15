import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { allLessons } from "@/lib/content";
import { db } from "@/lib/db";
import { areaShort } from "@/lib/constants";

export const metadata = { title: "Admin · Lessons" };

export default async function AdminLessons() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const pass = new Map((db.prepare("SELECT lesson_id, COUNT(*) n, AVG(passed) rate FROM quiz_attempts GROUP BY lesson_id").all() as { lesson_id: string; n: number; rate: number }[]).map((r) => [r.lesson_id, r]));
  const linked = new Map((db.prepare("SELECT linked_lesson_id id, COUNT(*) n FROM questions WHERE status != 'retired' GROUP BY linked_lesson_id").all() as { id: string; n: number }[]).map((r) => [r.id, r.n]));
  return (
    <div>
      <div className="spread"><h1>Lessons</h1><Link className="btn btn-primary" href="/admin/lessons/new">New lesson</Link></div>
      <div className="table-wrap card"><table>
        <thead><tr><th>Id</th><th>Area</th><th>Level</th><th>Title</th><th>Status</th><th>Linked qs</th><th>Quiz pass rate</th></tr></thead>
        <tbody>{allLessons().map((l) => { const p = pass.get(l.id); return (
          <tr key={l.id}><td><Link href={`/admin/lessons/${l.id}`}>{l.id}</Link></td><td>{areaShort(l.area)}</td><td>{l.level}</td><td>{l.title}</td>
            <td>{l.status}{l.needs_review ? <> <span className="badge badge-aging">needs review</span></> : null}</td><td>{linked.get(l.id) ?? 0}</td><td>{p ? `${Math.round(p.rate * 100)}% (${p.n})` : "—"}</td></tr>); })}</tbody>
      </table></div>
    </div>
  );
}
