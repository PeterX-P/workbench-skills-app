import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { disciplineName } from "@/lib/constants";
import { lessonsMasteredCount, streakFor } from "@/lib/progress";
import { overallHistory } from "@/lib/scores";
import { fmtDate } from "@/lib/time";

export default async function PublicProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = db.prepare("SELECT id, name, discipline, bio, timezone, share_scores, share_token FROM users WHERE id = ?").get(id) as { id: string; name: string | null; discipline: string | null; bio: string | null; timezone: string; share_scores: number; share_token: string } | undefined;
  if (!u) notFound();
  const posts = db.prepare("SELECT id, title, created_at FROM posts WHERE user_id = ? AND status = 'published' ORDER BY created_at DESC LIMIT 20").all(id) as { id: string; title: string; created_at: string }[];
  const helpful = db.prepare(`SELECT c.id, c.post_id, c.created_at, p.title FROM comments c JOIN posts p ON p.id = c.post_id
    WHERE c.user_id = ? AND c.helpful = 1 AND c.status = 'published' AND p.status = 'published' ORDER BY c.created_at DESC LIMIT 20`).all(id) as { id: string; post_id: string; created_at: string; title: string }[];
  const hist = overallHistory(id);
  const improvement = hist.length > 1 ? { delta: hist[hist.length - 1].score - hist[0].score, since: new Date(hist[0].date).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }) } : null;
  return (
    <div className="container">
      <h1>{u.name || "Engineer"}</h1>
      <p className="muted">{u.discipline ? disciplineName(u.discipline) : ""}</p>
      {u.bio && <p>{u.bio}</p>}
      <div className="grid2">
        <div className="card"><div className="step-label">Lessons mastered</div><div className="hero-score">{lessonsMasteredCount(id)}</div></div>
        <div className="card"><div className="step-label">Current streak</div><div className="hero-score">{streakFor(u)}</div></div>
      </div>
      {improvement && improvement.delta > 0 && <div className="card"><div className="step-label">Score improvement</div><div className="hero-score">+{improvement.delta}</div><div className="small muted">since {improvement.since}</div></div>}
      {u.share_scores ? <p><Link href={`/share/${u.share_token}`}>See shared score card →</Link></p> : null}
      <div className="card">
        <h2>Contributions</h2>
        {!posts.length && !helpful.length ? (
          <div className="empty"><p>No contributions yet.</p><Link className="btn" href="/library/new">Share a use case</Link></div>
        ) : (
          <>
            {posts.length > 0 && <><h3>Use cases</h3><ul>{posts.map((p) => <li key={p.id}><Link href={`/library/${p.id}`}>{p.title}</Link> <span className="small muted">{fmtDate(p.created_at)}</span></li>)}</ul></>}
            {helpful.length > 0 && <><h3>Helpful comments</h3><ul>{helpful.map((c) => <li key={c.id}>On <Link href={`/library/${c.post_id}#c-${c.id}`}>{c.title}</Link> <span className="small muted">{fmtDate(c.created_at)}</span></li>)}</ul></>}
          </>
        )}
      </div>
    </div>
  );
}
