import Link from "next/link";
import Markdown from "./Markdown";
import { areaName, disciplineName } from "@/lib/constants";
import type { Changelog, Release, ReleaseItems } from "@/lib/releases";
import { getPost } from "@/lib/library";
import { fmtDate } from "@/lib/time";

export default function ChangelogView({ release, changelog, items, preview }: { release: Release; changelog: Changelog | null; items: ReleaseItems; preview?: boolean }) {
  const featured = (changelog?.featured_post_ids || []).map((id) => getPost(id)).filter((p) => p && p.status === "published");
  const qByArea = items.newQuestions.reduce<Record<string, number>>((m, q) => ((m[q.area] = (m[q.area] || 0) + 1), m), {});
  return (
    <article>
      <div className="small muted">{release.published_at ? fmtDate(release.published_at) : "Draft"} · Monthly update</div>
      <h1 style={{ marginTop: 4 }}>{changelog?.title || `What changed: ${release.title}`}</h1>
      {changelog ? <Markdown text={changelog.body} /> : <p className="muted">No update written yet.</p>}
      <div className="card">
        <h2>New in the test</h2>
        {Object.keys(qByArea).length ? <ul>{Object.entries(qByArea).map(([a, n]) => <li key={a}>{n} new question{n > 1 ? "s" : ""} in {areaName(a)}</li>)}</ul> : <p className="muted small">No new questions this month.</p>}
        {items.retiringQuestions.length > 0 && <p className="small muted">{items.retiringQuestions.length} older question{items.retiringQuestions.length > 1 ? "s" : ""} retired.</p>}
        <h2>New lessons</h2>
        {items.newLessons.length ? <ul>{items.newLessons.map((l) => <li key={l.id}>{preview ? l.title : <Link href={`/lessons/${l.id}`}>{l.title}</Link>} <span className="small muted">· {areaName(l.area)}</span></li>)}</ul> : <p className="muted small">No new lessons this month.</p>}
        {!preview && <Link className="btn btn-primary" href="/progress">Refresh my score</Link>}
      </div>
      {featured.length > 0 && (
        <div className="card"><h2>Featured community use cases</h2>
          <ul>{featured.map((p) => <li key={p!.id}><Link href={`/library/${p!.id}`}>{p!.title}</Link> <span className="small muted">· {disciplineName(p!.discipline)}</span></li>)}</ul>
        </div>
      )}
    </article>
  );
}
