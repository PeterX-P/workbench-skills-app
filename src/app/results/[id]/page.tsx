import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getQuestion, getLesson } from "@/lib/content";
import { asOf, freshnessFor, overallHistory, scoreSummary } from "@/lib/scores";
import { levelForScore } from "@/lib/constants";
import { compareRetake } from "@/lib/scoring";
import ResultsView, { type ResultsData } from "@/components/ResultsView";
import { LineChart } from "@/components/Charts";
import ShareToggle from "@/components/ShareToggle";
import type { MissedItem } from "@/lib/test-engine";

export const metadata = { title: "Results" };

export default async function AttemptResults({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const att = db.prepare("SELECT * FROM attempts WHERE id = ? AND user_id = ?").get(id, user.id) as { id: string; kind: string; area: string | null; completed_at: string; overall_score: number | null } | undefined;
  if (!att) notFound();
  const rows = db.prepare("SELECT * FROM area_scores WHERE attempt_id = ?").all(id) as { area: string; score: number; se_points: number; tested_at: string }[];
  const missed: MissedItem[] = (db.prepare("SELECT question_id, choice FROM responses WHERE attempt_id = ? AND correct = 0 ORDER BY id").all(id) as { question_id: string; choice: number }[]).flatMap((r) => {
    const q = getQuestion(r.question_id);
    if (!q) return [];
    return [{ qid: q.id, area: q.area, topic: q.topic, text: q.text, options: q.options, choice: r.choice, correct: q.correct, explanation: q.explanation, lessonId: q.linked_lesson_id, lessonTitle: getLesson(q.linked_lesson_id)?.title ?? null }];
  });
  // Overall view uses the latest score in every area (a retake changes one area).
  const summary = scoreSummary(user.id);
  const areas = (att.kind === "full" ? rows.map((r) => ({ ...r, level: levelForScore(r.score) })) : summary.areas.map((a) => ({ area: a.area, score: a.score, se_points: a.sePoints, tested_at: a.testedAt, level: a.level })))
    .map((r) => ({ area: r.area, score: r.score, sePoints: r.se_points, level: r.level, freshness: freshnessFor(r.tested_at), asOf: asOf(r.tested_at) }));
  const oldest = att.kind === "full" ? att.completed_at : summary.overallDate;
  let retake: ResultsData["retake"] = null;
  if (att.kind === "retake" && att.area && rows[0]) {
    const prev = db.prepare("SELECT score, se_points FROM area_scores WHERE user_id = ? AND area = ? AND attempt_id != ? AND tested_at <= ? ORDER BY tested_at DESC, id DESC LIMIT 1").get(user.id, att.area, id, att.completed_at) as { score: number; se_points: number } | undefined;
    retake = prev ? { area: att.area, before: prev.score, after: rows[0].score, verdict: compareRetake({ score: prev.score, sePoints: prev.se_points }, { score: rows[0].score, sePoints: rows[0].se_points }).verdict } : { area: att.area, before: null, after: rows[0].score, verdict: "first" };
  }
  const data: ResultsData = {
    overall: att.overall_score, overallAsOf: oldest ? asOf(oldest) : null, overallFreshness: oldest ? freshnessFor(oldest) : null,
    areas, missed, retake,
  };
  const history = overallHistory(user.id);
  return (
    <div className="container">
      <h1>{att.kind === "retake" ? "Retake results" : "Your results"}</h1>
      <ResultsView data={data} cta={<Link className="btn btn-primary btn-big" href="/plan">Start my learning plan</Link>} />
      {history.length > 0 && (
        <div className="card">
          <h2>Score history</h2>
          <LineChart points={history} label="Overall AIQ over time" />
        </div>
      )}
      <div className="card">
        <h2>Share</h2>
        <p className="small muted">Your scores are private. If you choose, anyone with your link can see a score card with your current scores.</p>
        <ShareToggle shared={!!user.share_scores} token={user.share_token} />
      </div>
    </div>
  );
}
