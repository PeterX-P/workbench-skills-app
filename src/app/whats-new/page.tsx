import Link from "next/link";
import { getChangelog, publishedReleases, releaseItems } from "@/lib/releases";
import ChangelogView from "@/components/ChangelogView";

export const metadata = { title: "What changed this month" };

export default function WhatsNew() {
  const rels = publishedReleases();
  const withPost = rels.filter((r) => getChangelog(r.id));
  const latest = withPost[0];
  if (!latest) return <div className="container"><div className="card empty"><h1>What changed this month</h1><p>The first monthly update hasn&apos;t been published yet. Meanwhile, see where you stand.</p><Link className="btn btn-primary" href="/test">Take the test</Link></div></div>;
  return (
    <div className="container">
      <ChangelogView release={latest} changelog={getChangelog(latest.id)} items={releaseItems(latest.id)} />
      {withPost.length > 1 && <div className="card"><h2>Earlier updates</h2><ul>{withPost.slice(1).map((r) => <li key={r.id}><Link href={`/whats-new/${r.slug}`}>{r.title}</Link></li>)}</ul></div>}
    </div>
  );
}
