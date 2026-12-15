"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import ResultsView, { type ResultsData } from "./ResultsView";
import { loadTest } from "@/lib/anon-store";
import type { TestResult } from "@/lib/test-engine";
import { levelForScore } from "@/lib/constants";

export default function AnonResults() {
  const [data, setData] = useState<ResultsData | null | "none">(null);
  useEffect(() => {
    const t = loadTest();
    if (!t || !t.finishedAt || t.kind !== "full") { setData("none"); return; }
    fetch("/api/test/score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "full", answers: t.answers, token: t.token }) })
      .then((r) => r.json())
      .then(({ result }: { result: TestResult }) => {
        const asOf = new Date(t.finishedAt!).toLocaleDateString("en-US", { month: "long", year: "numeric" });
        const areas = result.areas.map((a) => ({ area: a.area, score: a.score, sePoints: a.sePoints, level: levelForScore(a.score), freshness: "current" as const, asOf }));
        const overall = areas.length ? Math.round(areas.reduce((s, a) => s + a.score, 0) / areas.length) : null;
        setData({ overall, overallAsOf: asOf, overallFreshness: "current", areas, missed: result.missed });
      })
      .catch(() => setData("none"));
  }, []);
  if (data === null) return <p className="muted">Loading your results…</p>;
  if (data === "none") return (
    <div className="card empty"><h1>No results yet</h1><p>Take the test to get your AIQ score and your learning plan.</p><Link className="btn btn-primary" href="/test">Take the test</Link></div>
  );
  return (
    <>
      <div className="notice warn">These results are only saved in this browser for 7 days. Sign in to keep them and get your learning plan.</div>
      <ResultsView data={data} cta={<Link className="btn btn-primary btn-big" href="/signin?next=/plan">Start my learning plan</Link>} />
    </>
  );
}
