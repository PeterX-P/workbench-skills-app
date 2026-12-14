import { notFound } from "next/navigation";
import { getChangelog, getReleaseBySlug, releaseItems } from "@/lib/releases";
import ChangelogView from "@/components/ChangelogView";

export default async function WhatsNewMonth({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = getReleaseBySlug(slug);
  if (!r || r.status !== "published") notFound();
  return <div className="container"><ChangelogView release={r} changelog={getChangelog(r.id)} items={releaseItems(r.id)} /></div>;
}
