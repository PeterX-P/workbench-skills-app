import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { listReleases } from "@/lib/releases";
import { createRelease } from "../actions";

export const metadata = { title: "Admin · Releases" };

export default async function Releases() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const rels = listReleases();
  return (
    <div>
      <h1>Monthly releases</h1>
      <p className="small muted">Questions, lessons and the &quot;What changed&quot; post ship together as one dated release. Content in the latest published release is marked &quot;new this month&quot; until the next one.</p>
      <div className="card"><table><thead><tr><th>Release</th><th>Status</th><th>Published</th></tr></thead>
        <tbody>{rels.map((r) => <tr key={r.id}><td><Link href={`/admin/releases/${r.id}`}>{r.title}</Link></td><td>{r.status}</td><td>{r.published_at?.slice(0, 10) ?? "—"}</td></tr>)}</tbody></table></div>
      <form action={createRelease} className="card row"><label style={{ margin: 0 }}>New release (YYYY-MM)</label><input name="slug" type="text" pattern="\d{4}-\d{2}" placeholder="2027-01" style={{ maxWidth: 140 }} /><button className="btn">Create</button></form>
    </div>
  );
}
