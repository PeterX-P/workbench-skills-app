import Link from "next/link";
import { AreaBars } from "./Charts";
import { FreshnessBadge, LevelBadge } from "./Badges";
import { areaName, areaShort, SCORE_NAME } from "@/lib/constants";
import type { Freshness } from "@/lib/scores";
import type { MissedItem } from "@/lib/test-engine";

export type ResultsData = {
  overall: number | null; overallAsOf: string | null; overallFreshness: Freshness | null;
  areas: { area: string; score: number; sePoints: number; level: string; freshness: Freshness; asOf: string }[];
  missed: MissedItem[];
  retake?: { area: string; before: number | null; after: number; verdict: "up" | "down" | "same" | "first" } | null;
};

export default function ResultsView({ data, cta }: { data: ResultsData; cta: React.ReactNode }) {
  const weakest = data.areas.slice().sort((a, b) => a.score - b.score).slice(0, 3).map((a) => areaShort(a.area));
  return (
    <div>
      {data.retake && (
        <div className="card">
          <div className="step-label">Area retake</div>
          <h2 style={{ marginTop: 4 }}>
            {data.retake.verdict === "first" || data.retake.before === null ? `${areaName(data.retake.area)}: ${data.retake.after}`
              : data.retake.verdict === "same" ? `${areaName(data.retake.area)}: about the same (${data.retake.before} → ${data.retake.after})`
              : `${areaName(data.retake.area)}: ${data.retake.before} → ${data.retake.after}`}
          </h2>
          {data.retake.verdict === "same" && <p className="small muted">The change is within the measurement uncertainty of a short retake, so we don&apos;t count it as a real move up or down.</p>}
        </div>
      )}
      <div className="card">
        <div className="spread">
          <div>
            <div className="step-label">Your {SCORE_NAME} score</div>
            <div className="hero-score">{data.overall ?? "—"}</div>
            {data.overallAsOf && <div className="small muted">as of {data.overallAsOf}</div>}
          </div>
          <FreshnessBadge f={data.overallFreshness} />
        </div>
        <h3>By skill area</h3>
        <AreaBars areas={data.areas} />
        <p className="small muted" style={{ marginTop: 8 }}>Thin brackets show the measurement uncertainty. Short tests are noisy; retakes narrow it.</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Area</th><th>Score</th><th>Level</th><th>As of</th><th>Freshness</th></tr></thead>
            <tbody>
              {data.areas.map((a) => (
                <tr key={a.area}><td>{areaName(a.area)}</td><td>{a.score}</td><td><LevelBadge level={a.level} /></td><td>{a.asOf}</td><td><FreshnessBadge f={a.freshness} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>Questions you missed</h2>
        {data.missed.length === 0 ? <p className="muted">You didn&apos;t miss any. Your plan will focus on the next level up.</p> : (
          <ol style={{ paddingLeft: "1.2em" }}>
            {data.missed.map((m) => (
              <li key={m.qid} style={{ marginBottom: 18 }}>
                <div className="small muted">{areaName(m.area)} · {m.topic}</div>
                <p className="qtext">{m.text}</p>
                <div className="small"><span className="badge badge-stale">Your answer</span> {m.options[m.choice]}</div>
                <div className="small" style={{ marginTop: 4 }}><span className="badge badge-current">Correct</span> {m.options[m.correct]}</div>
                <p className="small" style={{ marginTop: 8 }}>{m.explanation}</p>
                <Link href={`/lessons/${m.lessonId}`} className="small">Lesson: {m.lessonTitle ?? "Open lesson"} →</Link>
              </li>
            ))}
          </ol>
        )}
        {weakest.length > 0 && <p><strong>Your plan starts with your {weakest.length} weakest areas: {weakest.join(", ")}.</strong></p>}
        {cta}
      </div>
    </div>
  );
}
