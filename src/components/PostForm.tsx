"use client";
import { useActionState, useEffect, useState } from "react";
import { createPost, type FormState } from "@/app/library/actions";
import { AREAS, DISCIPLINES } from "@/lib/constants";

type Draft = { title?: string; areas?: string[]; task?: string; workflow?: string };

export default function PostForm({ defaultDiscipline, defaultArea, fromDraft }: { defaultDiscipline: string; defaultArea?: string; fromDraft: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createPost, null);
  const [draft, setDraft] = useState<Draft>({ areas: defaultArea ? [defaultArea] : [] });
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!fromDraft) return;
    try { const d = JSON.parse(localStorage.getItem("usecase.draft") || "null"); if (d) { setDraft(d); setK((x) => x + 1); } } catch {}
  }, [fromDraft]);
  return (
    <form action={action} key={k} className="card">
      {fromDraft && draft.task && <div className="notice">Pre-filled from your lesson&apos;s &quot;Try it&quot; task. Edit anything before posting.</div>}
      <div className="notice warn small"><strong>Posting rules:</strong> no promotional posts, and disclose any affiliation with tools you mention.</div>
      <label htmlFor="title">Title</label>
      <input id="title" name="title" type="text" required maxLength={140} defaultValue={draft.title} placeholder="e.g. Batch-checking units in 40 legacy calc sheets" />
      <label htmlFor="discipline">Discipline</label>
      <select id="discipline" name="discipline" defaultValue={defaultDiscipline} required>{DISCIPLINES.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <fieldset style={{ border: "none", padding: 0, margin: "12px 0 0" }}>
        <legend style={{ fontWeight: 600, fontSize: ".93rem" }}>Skill area or areas</legend>
        <div className="grid2">{AREAS.map((a) => <label key={a.id} className="check"><input type="checkbox" name="areas" value={a.id} defaultChecked={draft.areas?.includes(a.id)} /> {a.name}</label>)}</div>
      </fieldset>
      <label htmlFor="task">Task <span className="hint">What were you trying to do?</span></label>
      <textarea id="task" name="task" required defaultValue={draft.task} />
      <label htmlFor="tools">Tools and model or version used</label>
      <input id="tools" name="tools" type="text" required placeholder="e.g. a chat assistant (version as shown in the app), Python 3.12" />
      <label htmlFor="workflow">Workflow or prompt <span className="hint">Code blocks allowed with ``` fences.</span></label>
      <p className="small" style={{ margin: "0 0 4px", color: "var(--warn)" }}>Remove company names, part numbers, drawings and client data before posting.</p>
      <textarea id="workflow" name="workflow" required style={{ minHeight: 180, fontFamily: "var(--mono)" }} defaultValue={draft.workflow} />
      <label htmlFor="link">Link to repo or snippet <span className="hint">(optional, https)</span></label>
      <input id="link" name="link" type="url" placeholder="https://" />
      <label htmlFor="result">Result</label>
      <textarea id="result" name="result" required />
      <div className="grid2">
        <div><label htmlFor="time_before">Time before <span className="hint">(optional)</span></label><div className="row" style={{ flexWrap: "nowrap" }}><input id="time_before" name="time_before" type="number" min="0" step="any" /><select name="time_before_unit" style={{ width: 110 }}><option value="min">minutes</option><option value="h">hours</option></select></div></div>
        <div><label htmlFor="time_after">Time after <span className="hint">(optional)</span></label><div className="row" style={{ flexWrap: "nowrap" }}><input id="time_after" name="time_after" type="number" min="0" step="any" /><select name="time_after_unit" style={{ width: 110 }}><option value="min">minutes</option><option value="h">hours</option></select></div></div>
      </div>
      <label htmlFor="watch_out">What failed or what to watch out for</label>
      <textarea id="watch_out" name="watch_out" required />
      <p className="small muted">The date is added automatically and always shown.</p>
      <label className="check"><input type="checkbox" name="affiliation_ok" required /> I have no commercial affiliation with tools mentioned, or I have disclosed it here.</label>
      <label className="check"><input type="checkbox" name="no_proprietary_ok" required /> This post contains no proprietary, client, or export-controlled information.</label>
      {state?.error && <div className="notice bad">{state.error}</div>}
      <button className="btn btn-primary btn-big" style={{ marginTop: 12 }} disabled={pending} onClick={() => localStorage.removeItem("usecase.draft")}>{pending ? "Posting…" : "Post use case"}</button>
    </form>
  );
}
