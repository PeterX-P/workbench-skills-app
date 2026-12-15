import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { db } from "@/lib/db";
import { approve } from "../actions";
import { areaShort } from "@/lib/constants";
import { mentionsRealStandard } from "@/lib/content";

export const metadata = { title: "Admin · Review queue" };

export default async function ReviewQueue() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const qs = db.prepare("SELECT id, area, topic, text, explanation FROM questions WHERE needs_review = 1 AND status != 'retired' ORDER BY area, id").all() as { id: string; area: string; topic: string; text: string; explanation: string }[];
  const ls = db.prepare("SELECT id, area, level, title FROM lessons WHERE needs_review = 1 AND status != 'retired' ORDER BY area, id").all() as { id: string; area: string; level: string; title: string }[];
  const cl = db.prepare("SELECT c.id, c.title, r.id AS release_id FROM changelog_posts c JOIN releases r ON r.id = c.release_id WHERE c.needs_review = 1").all() as { id: string; title: string; release_id: string }[];
  const total = qs.length + ls.length + cl.length;
  return (
    <div>
      <h1>Review queue</h1>
      <p className="small muted">Everything flagged needs_review, including all content that mentions a real code or standard, must be approved by an admin before it goes live. Check every cited clause against the actual document; fabricated-citation scenarios must say clearly in the explanation that the clause is fabricated.</p>
      {total === 0 && <div className="card empty"><p>Nothing waiting for review.</p></div>}
      {qs.length > 0 && <div className="card"><h2>Test questions ({qs.length})</h2>{qs.map((q) => (
        <div key={q.id} style={{ borderBottom: "1px solid var(--border)", padding: "10px 0" }}>
          <div className="spread"><strong><Link href={`/admin/questions/${q.id}`}>{q.id}</Link> · {areaShort(q.area)} · {q.topic}</strong>
            <form action={approve.bind(null, "question", q.id)}><button className="btn btn-small btn-primary">Approve</button></form></div>
          {mentionsRealStandard(q.text + q.explanation) && <span className="badge badge-aging">Mentions a real code or standard</span>}
          <p className="small qtext">{q.text}</p><p className="small muted">{q.explanation}</p>
        </div>))}</div>}
      {ls.length > 0 && <div className="card"><h2>Lessons ({ls.length})</h2>{ls.map((l) => (
        <div key={l.id} className="spread" style={{ borderBottom: "1px solid var(--border)", padding: "10px 0" }}>
          <span><Link href={`/admin/lessons/${l.id}`}>{l.title}</Link> <span className="small muted">· {areaShort(l.area)} · {l.level} · <Link href={`/lessons/${l.id}`}>preview</Link></span></span>
          <form action={approve.bind(null, "lesson", l.id)}><button className="btn btn-small btn-primary">Approve</button></form>
        </div>))}</div>}
      {cl.length > 0 && <div className="card"><h2>&quot;What changed&quot; posts</h2>{cl.map((c) => (
        <div key={c.id} className="spread"><Link href={`/admin/releases/${c.release_id}`}>{c.title}</Link><form action={approve.bind(null, "changelog", c.id)}><button className="btn btn-small btn-primary">Approve</button></form></div>))}</div>}
    </div>
  );
}
