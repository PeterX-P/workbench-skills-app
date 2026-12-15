import { requireAdmin } from "@/lib/auth";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getLesson, getQuiz } from "@/lib/content";
import { AREAS, DISCIPLINES, LEVELS } from "@/lib/constants";
import { saveLesson, retireLesson } from "../../actions";
import AdminForm from "@/components/AdminForm";

export default async function EditLesson({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const { id } = await params;
  const { saved } = await searchParams;
  const isNew = id === "new";
  const l = isNew ? null : getLesson(id);
  if (!isNew && !l) notFound();
  const quiz = l ? getQuiz(l.id) : [];
  return (
    <div>
      <div className="spread"><h1>{isNew ? "New lesson" : l!.title}</h1>{l && <Link href={`/lessons/${l.id}`}>Preview →</Link>}</div>
      {saved && <div className="notice good">Saved.</div>}
      {l && <p className="small muted">Version {l.version} · {l.status} · published {l.date_published?.slice(0, 10) ?? "not yet"} {l.needs_review ? "· needs review" : ""}</p>}
      <AdminForm action={saveLesson}>
        <label>Id</label><input name="id" type="text" defaultValue={l?.id} readOnly={!isNew} required pattern="[a-z0-9-]+" />
        <div className="grid2">
          <div><label>Skill area</label><select name="area" defaultValue={l?.area}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <div><label>Level</label><select name="level" defaultValue={l?.level}>{LEVELS.map((v) => <option key={v} value={v}>{v}</option>)}</select></div>
        </div>
        <label>Title</label><input name="title" type="text" defaultValue={l?.title} required />
        <label>Concept <span className="hint">(why it matters, 3–4 sentences)</span></label><textarea name="concept" defaultValue={l?.concept} required />
        <h3>Worked examples</h3>
        <p className="small muted">General is required. Users see their discipline&apos;s example, or the general one.</p>
        {DISCIPLINES.map((d) => <div key={d.id}><label>{d.id === "general" ? "General (fallback)" : d.name}</label><textarea name={`example_${d.id}`} defaultValue={l?.examples[d.id]} required={d.id === "general"} /></div>)}
        <label>Try it</label><textarea name="try_it" defaultValue={l?.try_it} required />
        <label>Pitfalls <span className="hint">(one per line)</span></label><textarea name="pitfalls" defaultValue={l?.pitfalls.join("\n")} required />
        <label>Prerequisites <span className="hint">(lesson ids, comma separated)</span></label><input name="prerequisites" type="text" defaultValue={l?.prerequisites.join(", ")} />
        <h3>Quick check (3–4 questions)</h3>
        <p className="small muted">Must be new scenarios. Saving checks every question against the test bank and warns about look-alikes.</p>
        {[0, 1, 2, 3].map((i) => (
          <fieldset key={i} className="card" style={{ background: "var(--surface-2)" }}>
            <legend className="small">Question {i + 1}{i === 3 ? " (optional)" : ""}</legend>
            <textarea name={`quiz${i}_text`} defaultValue={quiz[i]?.text} placeholder="Scenario" />
            {[0, 1, 2, 3].map((j) => <input key={j} name={`quiz${i}_opt${j}`} type="text" defaultValue={quiz[i]?.options[j]} placeholder={`Option ${String.fromCharCode(65 + j)}`} style={{ marginTop: 6 }} />)}
            <label>Correct</label><select name={`quiz${i}_correct`} defaultValue={quiz[i]?.correct ?? 0}>{[0, 1, 2, 3].map((j) => <option key={j} value={j}>{String.fromCharCode(65 + j)}</option>)}</select>
            <label>Explanation</label><textarea name={`quiz${i}_explanation`} defaultValue={quiz[i]?.explanation} />
          </fieldset>
        ))}
        <label>Status</label>
        <select name="status" defaultValue={l?.status ?? "draft"}><option value="draft">Draft (goes live with its release)</option><option value="active">Active</option><option value="retired">Retired</option></select>
        <label className="check" style={{ marginTop: 12 }}><input type="checkbox" name="needs_review" defaultChecked={!!l?.needs_review} disabled={!!l?.needs_review} /> Needs review {l?.needs_review ? "(clear it by approving the item in the review queue)" : "(auto-set when a real code or standard is mentioned)"}</label>
      </AdminForm>
      {l && l.status !== "retired" && (
        <div className="row">
          <form action={retireLesson.bind(null, l.id, "release")}><button className="btn btn-small">Retire with next release</button></form>
          <form action={retireLesson.bind(null, l.id, "now")}><button className="btn btn-small btn-danger">Retire now</button></form>
        </div>
      )}
      <p><Link href="/admin/lessons">← All lessons</Link></p>
    </div>
  );
}
