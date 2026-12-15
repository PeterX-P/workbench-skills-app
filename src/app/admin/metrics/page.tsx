import { requireAdmin } from "@/lib/auth";
import { areaShort } from "@/lib/constants";
import { avgRetakeChange, bankHealth, lessonPassRates, planCompletion, questionAccuracy, retakeRateAfterRefresh, shareWhoPosted, week4Retention, weeklyActiveUsers } from "@/lib/metrics";

export const metadata = { title: "Admin · Metrics" };
export const dynamic = "force-dynamic";
const pct = (x: number) => `${Math.round(x * 100)}%`;

export default async function Metrics() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const wau = weeklyActiveUsers();
  const posted = shareWhoPosted();
  const plans = planCompletion();
  const acc = questionAccuracy();
  const flagged = acc.filter((q) => q.flag);
  return (
    <div>
      <h1>Metrics</h1>
      <div className="grid2">
        <div className="card"><div className="step-label">Weekly active users</div><div className="hero-score" style={{ fontSize: "2rem" }}>{wau[wau.length - 1].wau}</div>
          <div className="small muted">Last 8 weeks: {wau.map((w) => w.wau).join(" · ")}</div></div>
        <div className="card"><div className="step-label">Users who posted a use case</div><div className="hero-score" style={{ fontSize: "2rem" }}>{pct(posted.rate)}</div><div className="small muted">{posted.posted} of {posted.total}</div></div>
        <div className="card"><div className="step-label">Plan completion rate</div><div className="hero-score" style={{ fontSize: "2rem" }}>{pct(plans.rate)}</div><div className="small muted">{plans.completed} of {plans.total} plans finished</div></div>
      </div>
      <div className="card"><h2>Week-4 retention by signup cohort</h2>
        <table><thead><tr><th>Signup week</th><th>Users</th><th>Active in week 4</th><th>Rate</th></tr></thead>
          <tbody>{week4Retention().map((c) => <tr key={c.week}><td>{c.week}</td><td>{c.size}</td><td>{c.retained}</td><td>{pct(c.rate)}</td></tr>)}</tbody></table>
        <p className="small muted">Cohorts appear once they are 28 days old.</p></div>
      <div className="card"><h2>Retake rate after each monthly refresh</h2>
        <table><thead><tr><th>Release</th><th>Users with a prior score</th><th>Took a test before next release</th><th>Rate</th></tr></thead>
          <tbody>{retakeRateAfterRefresh().map((r) => <tr key={r.release}><td>{r.release}</td><td>{r.eligible}</td><td>{r.retook}</td><td>{pct(r.rate)}</td></tr>)}</tbody></table></div>
      <div className="card"><h2>Average score change per area retake</h2>
        <table><thead><tr><th>Area</th><th>Retakes</th><th>Average change</th></tr></thead>
          <tbody>{avgRetakeChange().map((r) => <tr key={r.area}><td>{areaShort(r.area)}</td><td>{r.n}</td><td>{r.avg === null ? "—" : `${r.avg > 0 ? "+" : ""}${r.avg.toFixed(1)}`}</td></tr>)}</tbody></table></div>
      <div className="card"><h2>Lesson pass rates</h2>
        <div className="table-wrap"><table><thead><tr><th>Lesson</th><th>Attempts</th><th>Pass rate</th><th>First-try pass</th></tr></thead>
          <tbody>{lessonPassRates().map((l) => <tr key={l.id}><td>{l.title}</td><td>{l.attempts}</td><td>{pct(l.rate)}</td><td>{l.first_try === null ? "—" : pct(l.first_try)}</td></tr>)}</tbody></table></div></div>
      <div className="card"><h2>Question accuracy</h2>
        <p className="small muted">Flags need at least 20 responses. {flagged.length} flagged.</p>
        <div className="table-wrap"><table><thead><tr><th>Question</th><th>Area</th><th>Difficulty</th><th>Responses</th><th>Accuracy</th><th>Flag</th></tr></thead>
          <tbody>{acc.map((q) => <tr key={q.id}><td><a href={`/admin/questions/${q.id}`}>{q.id}</a></td><td>{areaShort(q.area)}</td><td>{q.difficulty.toFixed(1)}</td><td>{q.n}</td><td>{q.n ? pct(q.accuracy) : "—"}</td><td>{q.flag ?? ""}</td></tr>)}</tbody></table></div></div>
      <div className="card"><h2>Question bank health</h2>
        <div className="table-wrap"><table><thead><tr><th>Area</th><th>Live</th><th>−2 to −1</th><th>−1 to 0</th><th>0 to +1</th><th>+1 to +2</th><th>Active users with &lt;5 unseen left</th></tr></thead>
          <tbody>{bankHealth().map((b) => <tr key={b.area}><td>{areaShort(b.area)}</td><td>{b.total}</td>{b.counts.map((c, i) => <td key={i}>{c}</td>)}<td>{pct(b.lowShare)} {b.lowShare > 0.2 ? <span className="badge badge-aging">write more</span> : null}</td></tr>)}</tbody></table></div></div>
    </div>
  );
}
