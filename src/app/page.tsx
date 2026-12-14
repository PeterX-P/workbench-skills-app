import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { APP_NAME, SCORE_NAME, areaName } from "@/lib/constants";
import { asOf, scoreSummary } from "@/lib/scores";
import { activePlan, countDueReviews } from "@/lib/learning";
import { latestRelease } from "@/lib/content";
import { FreshnessBadge } from "@/components/Badges";

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const user = await currentUser();
  const rel = latestRelease();
  if (!user) {
    return (
      <div className="container">
        {deleted && <div className="notice good">Your account and data have been deleted.</div>}
        <section style={{ padding: "32px 0 8px" }}>
          <h1 style={{ fontSize: "2rem" }}>How productive are you with AI, as of this month?</h1>
          <p className="muted" style={{ fontSize: "1.1rem" }}>{APP_NAME} is a free, living skills test for engineers. Realistic scenarios, not trivia. Your {SCORE_NAME} score is stamped with the date you earned it, because the test changes every month as AI does.</p>
          <Link href="/test" className="btn btn-primary btn-big">Take the test (about 15 min)</Link>
          <p className="small muted">No account needed to start.</p>
        </section>
        <div className="grid2">
          <div className="card"><h3>Living AIQ test</h3><p className="small muted">Adaptive, 0–100, across six skill areas: tools, prompting, agents, verification, data and IP, and workflow fit.</p></div>
          <div className="card"><h3>5-minute lessons</h3><p className="small muted">Every missed question points to a lesson with an example from your discipline and a quick check. Spaced review keeps it from fading.</p></div>
          <div className="card"><h3>Use-case library</h3><p className="small muted">Structured, dated examples from engineers: the task, the workflow, the time saved and what went wrong.</p></div>
          <div className="card"><h3>What changed this month</h3><p className="small muted">A short monthly update on what changed in AI that matters for engineering work. {rel && <Link href="/whats-new">Read the latest →</Link>}</p></div>
        </div>
      </div>
    );
  }
  const s = scoreSummary(user.id);
  const plan = activePlan(user.id);
  const today = plan?.items.find((i) => !i.completed_at);
  const due = countDueReviews(user);
  const newTopicAreas = s.areas.filter((a) => a.newTopics > 0);
  return (
    <div className="container">
      <h1>Welcome back{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
      {!s.areas.length ? (
        <div className="card empty"><h2>Start with the test</h2><p>Take the test to get your {SCORE_NAME} score and your learning plan.</p><Link className="btn btn-primary" href="/test">Take the test</Link></div>
      ) : (
        <>
          <div className="card spread">
            <div><div className="step-label">Your {SCORE_NAME}</div><div className="hero-score">{s.overall}</div><div className="small muted">as of {asOf(s.overallDate!)}</div></div>
            <div className="stack" style={{ textAlign: "right" }}><FreshnessBadge f={s.overallFreshness} /><Link href="/progress" className="small">See progress →</Link></div>
          </div>
          {newTopicAreas.map((a) => (
            <div key={a.area} className="notice">{a.newTopics} new topic{a.newTopics > 1 ? "s" : ""} in {areaName(a.area)} since your last test. <Link href={`/test?area=${a.area}`}>Quick retake →</Link></div>
          ))}
          <div className="card">
            <div className="step-label">Today</div>
            {today ? (<><h2 style={{ marginTop: 4 }}>{today.title}</h2><p className="small muted">{areaName(today.area)} · 5 min · {today.reason}</p>
              <Link className="btn btn-primary" href={`/lessons/${today.lesson_id}`}>{due ? `Warm up (${Math.min(due, 3)}) and start` : "Start lesson"}</Link></>)
              : <p className="muted">Your plan is up to date. <Link href="/plan">See your plan</Link></p>}
          </div>
        </>
      )}
      {rel && <p className="small"><Link href="/whats-new">What changed this month: {rel.title} →</Link></p>}
    </div>
  );
}
