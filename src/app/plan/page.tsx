import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { activePlan, countDueReviews, regeneratePlan, retakeOffers } from "@/lib/learning";
import { scoreSummary } from "@/lib/scores";
import { areaName } from "@/lib/constants";
import { LevelBadge } from "@/components/Badges";

export const metadata = { title: "Learning plan" };

export default async function PlanPage() {
  const user = await currentUser();
  if (!user) {
    return <div className="container"><div className="card empty"><h1>Your learning plan</h1><p>Take the test to get your learning plan. Already took it? Sign in to attach your results.</p>
      <div className="row" style={{ justifyContent: "center" }}><Link className="btn btn-primary" href="/test">Take the test</Link><Link className="btn" href="/signin?next=/plan">Sign in</Link></div></div></div>;
  }
  const s = scoreSummary(user.id);
  if (!s.areas.length) return <div className="container"><div className="card empty"><h1>Your learning plan</h1><p>Take the test to get your learning plan.</p><Link className="btn btn-primary" href="/test">Take the test</Link></div></div>;
  let plan = activePlan(user.id);
  if (!plan) { regeneratePlan(user.id); plan = activePlan(user.id); }
  const items = plan?.items ?? [];
  const todayIdx = items.findIndex((i) => !i.completed_at);
  const today = todayIdx >= 0 ? items[todayIdx] : null;
  const due = countDueReviews(user);
  const offers = retakeOffers(user.id);
  const done = items.filter((i) => i.completed_at).length;
  return (
    <div className="container">
      <h1>Your learning plan</h1>
      <p className="small muted">One lesson a day is the suggested pace, not a limit. Keep going whenever you like.</p>
      {offers.map((o) => <div key={o.area} className="notice good">{o.reason} <Link href={`/test?area=${o.area}`}>Take a 5-question {areaName(o.area)} retake →</Link></div>)}
      {today ? (
        <div className="card">
          <div className="step-label">Today&apos;s lesson</div>
          <h2 style={{ marginTop: 4 }}>{today.title}</h2>
          <p className="small muted">{areaName(today.area)} · <LevelBadge level={today.level} /> · 5 min</p>
          <p className="small">{today.reason}</p>
          {due > 0 && <p className="small muted">Starts with a 1-minute warm-up: {Math.min(due, 3)} review question{Math.min(due, 3) > 1 ? "s" : ""} due.</p>}
          <Link className="btn btn-primary btn-big" href={`/lessons/${today.lesson_id}`}>Start</Link>
        </div>
      ) : (
        <div className="card empty"><h2>Plan complete</h2><p>Nice work. A new plan is built from your remaining gaps when lessons are available.</p></div>
      )}
      <div className="card">
        <div className="spread"><h2 style={{ margin: 0 }}>Plan</h2><span className="small muted">{done} of {items.length} done</span></div>
        <div className="progress" style={{ margin: "10px 0" }}><div style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></div>
        <ol className="plan-list">
          {items.map((i, n) => (
            <li key={i.position}>
              <span className={`plan-num ${i.completed_at ? "done" : ""}`}>{i.completed_at ? "✓" : n + 1}</span>
              <div>
                <Link href={`/lessons/${i.lesson_id}`}><strong>{i.title}</strong></Link>
                <div className="small muted">{areaName(i.area)} · {i.level} · 5 min</div>
                <div className="small">{i.reason}</div>
              </div>
            </li>
          ))}
        </ol>
        {plan?.short_message && <p className="notice">{plan.short_message}</p>}
      </div>
    </div>
  );
}
