import { areaShort } from "@/lib/constants";

/** Horizontal bars for the six area scores (one series, one hue; value labels in text ink). */
export function AreaBars({ areas }: { areas: { area: string; score: number; sePoints?: number }[] }) {
  return (
    <div className="bars" role="table" aria-label="Area scores">
      {areas.map((a) => (
        <div className="bar-row" role="row" key={a.area} title={`${areaShort(a.area)}: ${a.score}${a.sePoints ? ` (±${Math.round(a.sePoints)})` : ""}`}>
          <span role="cell">{areaShort(a.area)}</span>
          <div className="bar-track" role="cell" aria-hidden>
            <div className="bar-fill" style={{ width: `${a.score}%` }} />
            {a.sePoints ? <div className="bar-ci" style={{ left: `${Math.max(0, a.score - a.sePoints)}%`, width: `${Math.min(100, a.score + a.sePoints) - Math.max(0, a.score - a.sePoints)}%` }} /> : null}
          </div>
          <span className="bar-val" role="cell">{a.score}</span>
        </div>
      ))}
    </div>
  );
}

/** Simple line chart over time (0-100 scale), with native hover titles on each point. */
export function LineChart({ points, label, height = 160 }: { points: { date: string; score: number }[]; label: string; height?: number }) {
  if (!points.length) return null;
  const W = 600, H = height, padL = 28, padR = 12, padT = 10, padB = 22;
  const t0 = new Date(points[0].date).getTime(), t1 = new Date(points[points.length - 1].date).getTime();
  const x = (d: string) => points.length === 1 || t1 === t0 ? (padL + W - padR) / 2 : padL + ((new Date(d).getTime() - t0) / (t1 - t0)) * (W - padL - padR);
  const y = (s: number) => padT + (1 - s / 100) * (H - padT - padB);
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${points.map((p) => `${fmt(p.date)} ${p.score}`).join(", ")}`}>
        {[0, 50, 100].map((g) => (<g key={g}><line className="grid" x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} /><text x={padL - 6} y={y(g) + 4} textAnchor="end">{g}</text></g>))}
        {[40, 70].map((g) => <line key={g} className="grid" strokeDasharray="3 4" x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} />)}
        {points.length > 1 && <polyline className="line" points={points.map((p) => `${x(p.date)},${y(p.score)}`).join(" ")} />}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(p.date)} cy={y(p.score)} r={12} fill="transparent"><title>{`${fmt(p.date)}: ${p.score}`}</title></circle>
            <circle className="dot" cx={x(p.date)} cy={y(p.score)} r={4.5} pointerEvents="none" />
          </g>
        ))}
        <text x={padL} y={H - 6}>{fmt(points[0].date)}</text>
        {points.length > 1 && <text x={W - padR} y={H - 6} textAnchor="end">{fmt(points[points.length - 1].date)}</text>}
      </svg>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  );
}
