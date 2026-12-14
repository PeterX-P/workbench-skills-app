import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { scoreSummary } from "@/lib/scores";
import { asOf } from "@/lib/scores";
import { AreaBars } from "@/components/Charts";
import { FreshnessBadge } from "@/components/Badges";
import { APP_NAME, SCORE_NAME, disciplineName } from "@/lib/constants";

export const metadata = { title: "Score card", robots: { index: false } };

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const u = db.prepare("SELECT id, name, discipline, share_scores FROM users WHERE share_token = ?").get(token) as { id: string; name: string | null; discipline: string | null; share_scores: number } | undefined;
  if (!u || !u.share_scores) notFound();
  const s = scoreSummary(u.id);
  if (!s.areas.length) notFound();
  return (
    <div className="container">
      <div className="card">
        <div className="step-label">{SCORE_NAME} score card</div>
        <h1 style={{ marginTop: 4 }}>{u.name || "An engineer"}{u.discipline ? <span className="muted"> · {disciplineName(u.discipline)}</span> : null}</h1>
        <div className="spread"><div><div className="hero-score">{s.overall}</div><div className="small muted">as of {asOf(s.overallDate!)}</div></div><FreshnessBadge f={s.overallFreshness} /></div>
        <h3>By skill area</h3>
        <AreaBars areas={s.areas} />
      </div>
      <p className="muted small">Scores are stamped with the date they were earned because the test changes every month. <Link href="/test">Take the {APP_NAME} test</Link>.</p>
    </div>
  );
}
