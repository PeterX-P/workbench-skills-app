import { requireAdmin } from "@/lib/auth";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getChangelog, getRelease, publishBlockers, releaseItems } from "@/lib/releases";
import { saveChangelogAction, publishReleaseAction } from "../../actions";
import AdminForm from "@/components/AdminForm";
import ChangelogView from "@/components/ChangelogView";
import { areaShort } from "@/lib/constants";

export default async function ReleasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const { id } = await params;
  const rel = getRelease(id);
  if (!rel) notFound();
  const cl = getChangelog(id);
  const items = releaseItems(id);
  const blockers = rel.status === "draft" ? publishBlockers(id) : [];
  return (
    <div>
      <h1>{rel.title} <span className="badge badge-neutral">{rel.status}</span></h1>
      {rel.status === "draft" && (
        <AdminForm action={saveChangelogAction} submitLabel="Save post">
          <h2 style={{ marginTop: 0 }}>&quot;What changed this month&quot; post</h2>
          <input type="hidden" name="release_id" value={id} />
          <label>Title</label><input name="title" type="text" defaultValue={cl?.title ?? `What changed: ${rel.title}`} required />
          <label>Body <span className="hint">(Markdown: ## headings, - lists, **bold**, [links](https://…). Fill every [placeholder] before publishing.)</span></label>
          <textarea name="body" defaultValue={cl?.body} style={{ minHeight: 320, fontFamily: "var(--mono)" }} required />
          <label>Featured use-case post ids <span className="hint">(comma separated)</span></label><input name="featured" type="text" defaultValue={cl?.featured_post_ids.join(", ")} />
          <label className="check" style={{ marginTop: 12 }}><input type="checkbox" name="needs_review" defaultChecked={!!cl?.needs_review} disabled={!!cl?.needs_review} /> Needs review {cl?.needs_review ? "(clear it by approving the item in the review queue)" : "(auto-set when a real code or standard is mentioned)"}</label>
        </AdminForm>
      )}
      <div className="card">
        <h2>Contents</h2>
        <h3>New questions ({items.newQuestions.length})</h3>
        <ul className="small">{items.newQuestions.map((q) => <li key={q.id}><Link href={`/admin/questions/${q.id}`}>{q.id}</Link> · {areaShort(q.area)} · {q.topic} {q.needs_review ? <span className="badge badge-stale">needs review</span> : null}</li>)}</ul>
        <h3>New lessons ({items.newLessons.length})</h3>
        <ul className="small">{items.newLessons.map((l) => <li key={l.id}><Link href={`/admin/lessons/${l.id}`}>{l.title}</Link> · {areaShort(l.area)} · {l.level} {l.needs_review ? <span className="badge badge-stale">needs review</span> : null}</li>)}</ul>
        <h3>Retiring</h3>
        <ul className="small">{items.retiringQuestions.map((q) => <li key={q.id}>Question {q.id} · {q.topic}</li>)}{items.retiringLessons.map((l) => <li key={l.id}>Lesson {l.title}</li>)}{!items.retiringQuestions.length && !items.retiringLessons.length && <li className="muted">Nothing</li>}</ul>
      </div>
      <div className="card" style={{ borderStyle: "dashed" }}>
        <div className="step-label">Preview: as users will see it</div>
        <ChangelogView release={rel} changelog={cl} items={items} preview />
      </div>
      {rel.status === "draft" && (
        <>
          {blockers.length > 0 ? (
            <div className="notice bad"><strong>Publishing is blocked:</strong><ul className="small">{blockers.slice(0, 30).map((b, i) => <li key={i}>{b}</li>)}</ul>{blockers.length > 30 && <p className="small">…and {blockers.length - 30} more. See the <Link href="/admin/review">review queue</Link>.</p>}</div>
          ) : <div className="notice good">Ready to publish.</div>}
          <AdminForm action={publishReleaseAction} submitLabel="Publish release">
            <input type="hidden" name="release_id" value={id} />
            <p className="small">Publishing makes the new content live, retires the listed items, marks this release&apos;s content &quot;new this month&quot;, inserts new lessons near the front of every active plan and emails users who opted in to the monthly refresh. It can&apos;t be undone.</p>
            <label>Type PUBLISH to confirm</label><input name="confirm" type="text" autoComplete="off" />
          </AdminForm>
        </>
      )}
    </div>
  );
}
