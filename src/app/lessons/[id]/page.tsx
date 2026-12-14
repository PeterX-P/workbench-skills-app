import { notFound } from "next/navigation";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { getLesson, getQuiz, getQuizQuestion, isNewThisMonth, liveLessons } from "@/lib/content";
import { dueReviews, lessonExample, masteredSet, prereqCoveredByLevel } from "@/lib/learning";
import { scoreSummary } from "@/lib/scores";
import { relatedPosts } from "@/lib/library";
import { areaName, disciplineName, levelName } from "@/lib/constants";
import LessonFlow from "@/components/LessonFlow";
import { LevelBadge, NewBadge } from "@/components/Badges";
import { db } from "@/lib/db";

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  const lesson = getLesson(id);
  const isLive = lesson && lesson.status === "active" && !lesson.needs_review;
  if (!lesson || (!isLive && !user?.is_admin)) notFound();
  if (!user) {
    return <div className="container"><div className="card empty"><h1>{lesson.title}</h1><p>Sign in to take lessons and track what you&apos;ve mastered.</p><Link className="btn btn-primary" href={`/signin?next=/lessons/${id}`}>Sign in</Link></div></div>;
  }
  const quiz = getQuiz(id).map((q) => ({ id: q.id, text: q.text, options: q.options }));
  const reviews = dueReviews(user).flatMap((r) => { const q = getQuizQuestion(r.quiz_question_id); return q ? [{ id: q.id, text: q.text, options: q.options }] : []; });
  const mastered = masteredSet(user.id);
  const levels = new Map(scoreSummary(user.id).areas.map((a) => [a.area, { level: a.level }]));
  const live = liveLessons();
  const missingPrereqs = lesson.prerequisites.filter((p) => !mastered.has(p) && !prereqCoveredByLevel(p, live, levels)).map((p) => getLesson(p)).filter(Boolean);
  const ex = lessonExample(lesson, user.discipline);
  const related = relatedPosts(lesson.area, user.discipline);
  // Next lesson in the active plan, shown after a pass.
  const next = db.prepare(`SELECT pi.lesson_id, l.title FROM plan_items pi JOIN plans p ON p.id = pi.plan_id JOIN lessons l ON l.id = pi.lesson_id
    WHERE p.user_id = ? AND p.active = 1 AND pi.completed_at IS NULL AND pi.lesson_id != ? ORDER BY pi.position LIMIT 1`).get(user.id, id) as { lesson_id: string; title: string } | undefined;
  return (
    <div className="container">
      {!isLive && <div className="notice warn">Admin preview: this lesson is not live yet ({lesson.needs_review ? "needs review" : lesson.status}).</div>}
      <div className="small muted" style={{ marginTop: 16 }}>{areaName(lesson.area)} · <LevelBadge level={lesson.level} /> · 5 min {isNewThisMonth(lesson) && <NewBadge />} {mastered.has(id) && <span className="badge badge-current">Mastered</span>}</div>
      <h1 style={{ marginTop: 6 }}>{lesson.title}</h1>
      {missingPrereqs.length > 0 && <div className="notice">Recommended first: {missingPrereqs.map((p, i) => <span key={p!.id}>{i ? ", " : ""}<Link href={`/lessons/${p!.id}`}>{p!.title}</Link></span>)}</div>}
      <LessonFlow
        lesson={{ id, title: lesson.title, area: lesson.area, concept: lesson.concept, example: ex.text, exampleLabel: ex.discipline === "general" ? "General example" : `${disciplineName(ex.discipline)} example`, tryIt: lesson.try_it, pitfalls: lesson.pitfalls, levelName: levelName(lesson.level) }}
        quiz={quiz} reviews={reviews} discipline={user.discipline} next={next ? { id: next.lesson_id, title: next.title } : null}
      />
      <div className="card">
        <h2>Related use cases</h2>
        {related.length ? related.map((p) => (
          <div key={p.id} style={{ marginBottom: 10 }}>
            <Link href={`/library/${p.id}`}><strong>{p.title}</strong></Link>
            <div className="small muted">{disciplineName(p.discipline)} · Tried it — worked: {p.worked}{p.is_example ? " · Example" : ""}</div>
          </div>
        )) : <p className="muted small">No use cases for {areaName(lesson.area)} yet. <Link href={`/library/new?area=${lesson.area}`}>Be the first to share one.</Link></p>}
      </div>
    </div>
  );
}
