import { requireAdmin } from "@/lib/auth";
import { notFound } from "next/navigation";
import Link from "next/link";
import { allLessons, getQuestion } from "@/lib/content";
import { AREAS, DISCIPLINES, areaShort } from "@/lib/constants";
import { saveQuestion, retireQuestion } from "../../actions";
import AdminForm from "@/components/AdminForm";

export default async function EditQuestion({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const { id } = await params;
  const { saved } = await searchParams;
  const isNew = id === "new";
  const q = isNew ? null : getQuestion(id);
  if (!isNew && !q) notFound();
  const lessons = allLessons();
  return (
    <div>
      <h1>{isNew ? "New question" : `Question ${q!.id}`}</h1>
      {saved && <div className="notice good">Saved.</div>}
      {q && <p className="small muted">Version {q.version} · {q.status} · added {q.date_added?.slice(0, 10) ?? "not yet live"} {q.needs_review ? "· needs review" : ""}</p>}
      <AdminForm action={saveQuestion}>
        <label>Id</label><input name="id" type="text" defaultValue={q?.id} readOnly={!isNew} required pattern="[a-z0-9-]+" />
        <div className="grid2">
          <div><label>Skill area</label><select name="area" defaultValue={q?.area}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <div><label>Difficulty <span className="hint">(-2.0 to +2.0)</span></label><input name="difficulty" type="number" step="0.1" min="-2" max="2" defaultValue={q?.difficulty ?? 0} /></div>
        </div>
        <label>Topic <span className="hint">(short label, shown as &quot;Because you missed: …&quot;)</span></label><input name="topic" type="text" defaultValue={q?.topic} required />
        <label>Discipline tags</label>
        <div className="grid2">{DISCIPLINES.map((d) => <label key={d.id} className="check"><input type="checkbox" name="disciplines" value={d.id} defaultChecked={q?.disciplines.includes(d.id)} /> {d.name}</label>)}</div>
        <label>Scenario text <span className="hint">State units explicitly in calculations.</span></label><textarea name="text" defaultValue={q?.text} required style={{ minHeight: 160 }} />
        {[0, 1, 2, 3].map((i) => <div key={i}><label>Option {String.fromCharCode(65 + i)}</label><input name={`option${i}`} type="text" defaultValue={q?.options[i]} required /></div>)}
        <label>Correct option</label><select name="correct" defaultValue={q?.correct ?? 0}>{[0, 1, 2, 3].map((i) => <option key={i} value={i}>{String.fromCharCode(65 + i)}</option>)}</select>
        <label>Explanation</label><textarea name="explanation" defaultValue={q?.explanation} required />
        <label>Linked lesson <span className="hint">(required)</span></label>
        <select name="linked_lesson_id" defaultValue={q?.linked_lesson_id ?? ""} required><option value="" disabled>Choose a lesson</option>{lessons.map((l) => <option key={l.id} value={l.id}>{areaShort(l.area)} · {l.level} · {l.title} ({l.status}{l.needs_review ? ", needs review" : ""})</option>)}</select>
        <label>Status</label>
        <select name="status" defaultValue={q?.status ?? "draft"}><option value="draft">Draft (goes live with its release)</option><option value="active">Active</option><option value="retired">Retired</option></select>
        <label className="check" style={{ marginTop: 12 }}><input type="checkbox" name="needs_review" defaultChecked={!!q?.needs_review} disabled={!!q?.needs_review} /> Needs review {q?.needs_review ? "(clear it by approving the item in the review queue)" : "(auto-set when a real code or standard is mentioned)"}</label>
      </AdminForm>
      {q && q.status !== "retired" && (
        <div className="row">
          <form action={retireQuestion.bind(null, q.id, "release")}><button className="btn btn-small">Retire with next release</button></form>
          <form action={retireQuestion.bind(null, q.id, "now")}><button className="btn btn-small btn-danger">Retire now</button></form>
        </div>
      )}
      <p><Link href="/admin/questions">← All questions</Link></p>
    </div>
  );
}
