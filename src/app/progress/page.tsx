import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { AREAS, SCORE_NAME, levelName } from "@/lib/constants";
import { areaHistory, asOf, overallHistory, scoreSummary } from "@/lib/scores";
import { liveLessons } from "@/lib/content";
import { masteredSet, retakeOffers } from "@/lib/learning";
import { streakFor } from "@/lib/progress";
import { FreshnessBadge } from "@/components/Badges";
import { LineChart } from "@/components/Charts";

export const metadata = { title: "Progress" };

export default async function ProgressPage() {
  const user = await currentUser();
  if (!user) return <div className="container"><div className="card empty"><h1>Your progress</h1><p>Take the test to see your progress. Sign in to keep it.</p><Link className="btn btn-primary" href="/test">Take the test</Link></div></div>;
  const s = scoreSummary(user.id);
  if (!s.areas.length) return <div className="container"><div className="card empty"><h1>Your progress</h1><p>Take the test to start tracking your skills over time.</p><Link className="btn btn-primary" href="/test">Take the test</Link></div></div>;
  const lessons = liveLessons();
  const mastered = masteredSet(user.id);
  const streak = streakFor(user);
  const offers = retakeOffers(user.id);
  return (
    <div className="container">
      <h1>Progress</h1>
      <div className="grid2">
        <div className="card">
          <div className="step-label">Overall {SCORE_NAME}</div>
          <div className="spread"><div className="hero-score">{s.overall}</div><FreshnessBadge f={s.overallFreshness} /></div>
          <div className="small muted">as of {asOf(s.overallDate!)} (your oldest area score)</div>
        </div>
        <div className="card">
          <div className="step-label">Streak</div>
          <div className="hero-score">{streak}<span className="small muted" style={{ fontSize: "1rem", fontWeight: 400 }}> day{streak === 1 ? "" : "s"}</span></div>
          <div className="small muted">Days with a lesson or review. One missed day a week won&apos;t break it.</div>
        </div>
      </div>
      <div className="card"><h2>Overall score history</h2><LineChart points={overallHistory(user.id)} label="Overall score history" /></div>
      {AREAS.map((a) => {
        const sc = s.areas.find((x) => x.area === a.id);
        if (!sc) return null;
        const atLevel = lessons.filter((l) => l.area === a.id && l.level === sc.level);
        const done = atLevel.filter((l) => mastered.has(l.id)).length;
        const offer = offers.find((o) => o.area === a.id);
        return (
          <div className="card" key={a.id}>
            <div className="spread"><h2 style={{ margin: 0 }}>{a.name}</h2><FreshnessBadge f={sc.freshness} /></div>
            <div className="row small" style={{ margin: "8px 0" }}>
              <span>Score <strong>{sc.score}</strong> <span className="muted">as of {asOf(sc.testedAt)}</span></span>
              <span>Level <strong>{levelName(sc.level)}</strong></span>
              <span>Lessons mastered at this level <strong>{done} / {atLevel.length}</strong></span>
            </div>
            <div className="progress"><div style={{ width: `${atLevel.length ? (done / atLevel.length) * 100 : 0}%` }} /></div>
            {sc.newTopics > 0 && <p className="small">{sc.newTopics} new topic{sc.newTopics > 1 ? "s" : ""} in {a.name} since your last test.</p>}
            {offer && <p className="small"><Link href={`/test?area=${a.id}`}>Take a quick 5-question retake →</Link></p>}
            <LineChart points={areaHistory(user.id, a.id)} label={`${a.name} score history`} height={120} />
          </div>
        );
      })}
    </div>
  );
}
