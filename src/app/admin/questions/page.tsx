import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { db } from "@/lib/db";
import { allQuestions } from "@/lib/content";
import { AREAS, areaShort } from "@/lib/constants";

export const metadata = { title: "Admin · Questions" };

export default async function AdminQuestions({ searchParams }: { searchParams: Promise<{ area?: string; status?: string }> }) {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const sp = await searchParams;
  const acc = new Map((db.prepare("SELECT question_id, COUNT(*) n, AVG(correct) acc FROM responses GROUP BY question_id").all() as { question_id: string; n: number; acc: number }[]).map((r) => [r.question_id, r]));
  const qs = allQuestions().filter((q) => (!sp.area || q.area === sp.area) && (!sp.status || q.status === sp.status || (sp.status === "review" && q.needs_review)));
  return (
    <div>
      <div className="spread"><h1>Test questions</h1><Link className="btn btn-primary" href="/admin/questions/new">New question</Link></div>
      <div className="tabs">
        <Link href="/admin/questions" className={!sp.area ? "active" : ""}>All areas</Link>
        {AREAS.map((a) => <Link key={a.id} href={`/admin/questions?area=${a.id}${sp.status ? `&status=${sp.status}` : ""}`} className={sp.area === a.id ? "active" : ""}>{a.short}</Link>)}
      </div>
      <div className="tabs">{["", "active", "draft", "retired", "review"].map((s) => <Link key={s} href={`/admin/questions?${sp.area ? `area=${sp.area}&` : ""}status=${s}`} className={(sp.status || "") === s ? "active" : ""}>{s || "any status"}</Link>)}</div>
      <div className="table-wrap card"><table>
        <thead><tr><th>Id</th><th>Area</th><th>Diff.</th><th>Topic</th><th>Status</th><th>Responses</th><th>Accuracy</th></tr></thead>
        <tbody>{qs.map((q) => { const a = acc.get(q.id); return (
          <tr key={q.id}>
            <td><Link href={`/admin/questions/${q.id}`}>{q.id}</Link></td><td>{areaShort(q.area)}</td><td>{q.difficulty.toFixed(1)}</td><td>{q.topic}</td>
            <td>{q.status}{q.needs_review ? <> <span className="badge badge-aging">needs review</span></> : null}</td>
            <td>{a?.n ?? 0}</td><td>{a ? `${Math.round(a.acc * 100)}%` : "—"}</td>
          </tr>); })}</tbody>
      </table></div>
    </div>
  );
}
