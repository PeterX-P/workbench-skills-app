import Link from "next/link";
import { AREAS, DISCIPLINES, areaShort, disciplineName } from "@/lib/constants";
import { isOutdated, listPosts } from "@/lib/library";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Use-case library" };

export default async function Library({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const sort = sp.sort === "worked" ? "worked" : "new";
  const posts = listPosts({ discipline: sp.discipline, area: sp.area, tool: sp.tool, q: sp.q, sort });
  const filtered = !!(sp.discipline || sp.area || sp.tool || sp.q);
  return (
    <div className="container">
      <div className="spread"><h1>Use-case library</h1><Link className="btn btn-primary" href="/library/new">Share a use case</Link></div>
      <p className="muted small">Structured, dated examples of how engineers used AI in real work. Older than 6 months? We flag it, because tools change fast.</p>
      <form className="card" method="get">
        <div className="grid2">
          <div><label htmlFor="q">Search</label><input id="q" name="q" type="search" defaultValue={sp.q} placeholder="e.g. CSV, FEA, report" /></div>
          <div><label htmlFor="tool">Tool</label><input id="tool" name="tool" type="text" defaultValue={sp.tool} placeholder="e.g. coding agent" /></div>
          <div><label htmlFor="discipline">Discipline</label><select id="discipline" name="discipline" defaultValue={sp.discipline ?? ""}><option value="">All</option>{DISCIPLINES.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label htmlFor="area">Skill area</label><select id="area" name="area" defaultValue={sp.area ?? ""}><option value="">All</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <div><label htmlFor="sort">Sort</label><select id="sort" name="sort" defaultValue={sort}><option value="new">Newest</option><option value="worked">Most &quot;worked&quot;</option></select></div>
        </div>
        <div className="row" style={{ marginTop: 12 }}><button className="btn btn-primary">Apply</button>{filtered && <Link href="/library" className="small">Clear filters</Link>}</div>
      </form>
      {posts.length === 0 ? (
        <div className="card empty">
          <h2>{filtered ? "No matching use cases" : "No use cases yet"}</h2>
          <p>{sp.discipline && !sp.q && !sp.tool ? `No use cases yet for ${disciplineName(sp.discipline).toLowerCase()}. Be the first to share one.` : filtered ? "Try fewer filters, or share the first one." : "Be the first to share how you used AI in real work."}</p>
          <Link className="btn btn-primary" href={`/library/new${sp.discipline ? `?discipline=${sp.discipline}` : ""}`}>Share a use case</Link>
        </div>
      ) : posts.map((p) => (
        <Link key={p.id} href={`/library/${p.id}`} className="card" style={{ display: "block", color: "inherit", textDecoration: "none" }}>
          <div className="row small muted">
            {p.is_example ? <span className="badge badge-accent">Example</span> : null}
            {isOutdated(p) && <span className="badge badge-aging">May be outdated</span>}
            <span>{disciplineName(p.discipline)}</span><span>·</span><span>{p.areas.map(areaShort).join(", ")}</span><span>·</span><span>{fmtDate(p.created_at)}</span>
          </div>
          <h3 style={{ margin: "6px 0" }}>{p.title}</h3>
          <p className="small muted" style={{ margin: 0 }}>{p.task.slice(0, 180)}{p.task.length > 180 ? "…" : ""}</p>
          <div className="row small" style={{ marginTop: 8 }}><span>Tried it — worked: {p.worked}</span><span>Didn&apos;t work: {p.failed}</span><span>Comments: {p.comments}</span></div>
        </Link>
      ))}
    </div>
  );
}
