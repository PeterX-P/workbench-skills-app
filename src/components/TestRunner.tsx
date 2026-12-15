"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { loadTest, saveTest, clearTest, newTest, type StoredTest } from "@/lib/anon-store";

type Q = { id: string; area: string; areaName: string; text: string; options: string[] };
type Props = { kind: "full" | "retake"; area: string | null; areaName?: string; signedIn: boolean; total: number };

export default function TestRunner({ kind, area, areaName, signedIn, total }: Props) {
  const router = useRouter();
  const [test, setTest] = useState<StoredTest | null>(null);
  const [q, setQ] = useState<Q | null>(null);
  const [idx, setIdx] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const shownAt = useRef(Date.now());

  useEffect(() => {
    const t = loadTest();
    if (t && !t.finishedAt && t.kind === kind && t.area === area) { setTest(t); }
  }, [kind, area]);

  const body = (t: StoredTest) => JSON.stringify({ kind: t.kind, area: t.area, answers: t.answers, token: t.token });

  const finish = useCallback(async (t: StoredTest) => {
    const done = { ...t, finishedAt: new Date().toISOString() };
    saveTest(done);
    const res = await fetch("/api/test/finish", { method: "POST", headers: { "content-type": "application/json" }, body: body(done) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not finish the test");
    if (data.attemptId) { clearTest(); router.push(`/results/${data.attemptId}`); }
    else router.push("/results");
  }, [router]);

  const fetchNext = useCallback(async (t: StoredTest) => {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/test/next", { method: "POST", headers: { "content-type": "application/json" }, body: body(t) });
      const data = await res.json();
      if (res.status === 409) { clearTest(); setTest(null); setStarted(false); throw new Error(data.error); }
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      const withToken = { ...t, token: data.token as string };
      saveTest(withToken); setTest(withToken);
      if (data.done) { await finish(withToken); return; }
      setQ(data.question); setIdx(data.index); setChoice(null); shownAt.current = Date.now();
      window.scrollTo({ top: 0 });
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }, [finish]);

  const start = (resume: boolean) => {
    const t = resume && test ? test : newTest(kind, area, signedIn ? "user" : "anon");
    saveTest(t); setTest(t); setStarted(true); fetchNext(t);
  };

  const submit = () => {
    if (choice === null || !q || !test) return;
    const t = { ...test, answers: [...test.answers, { qid: q.id, choice, ms: Date.now() - shownAt.current, at: new Date().toISOString() }] };
    saveTest(t); setTest(t); fetchNext(t);
  };

  if (!started) {
    const resumable = test && test.answers.length > 0;
    return (
      <div className="card">
        {kind === "full" ? (
          <>
            <h1>Your AIQ test</h1>
            <p>About {total} realistic engineering scenarios across six skill areas. It adapts to you as you go and takes about 15 minutes. Explanations come at the end.</p>
            <ul className="small muted">
              <li>One answer per question, no going back.</li>
              <li>Your score is stamped with today&apos;s date. The test changes monthly, so a score is only as current as the day you earned it.</li>
              {!signedIn && <li>No account needed to start. Your progress is saved in this browser for 7 days; sign in any time to keep it.</li>}
            </ul>
          </>
        ) : (
          <>
            <h1>Quick retake: {areaName}</h1>
            <p>Five questions in {areaName} only. Your previous result picks where the questions start, but your new score starts from a clean slate.</p>
          </>
        )}
        <div className="row" style={{ marginTop: 16 }}>
          {resumable ? (
            <>
              <button className="btn btn-primary" onClick={() => start(true)}>Resume (question {test!.answers.length + 1})</button>
              <button className="btn" onClick={() => start(false)}>Start over</button>
            </>
          ) : (
            <button className="btn btn-primary btn-big" onClick={() => start(false)}>Start</button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="spread small muted" style={{ marginTop: 16 }}>
        <span>Question {Math.min(idx + 1, total)} of {total}</span>
        {q && <span className="badge badge-neutral">{q.areaName}</span>}
      </div>
      <div className="progress" style={{ margin: "8px 0 4px" }}><div style={{ width: `${(idx / total) * 100}%` }} /></div>
      {err && <div className="notice bad">{err} <button className="linkbtn" onClick={() => test && fetchNext(test)}>Try again</button></div>}
      {q && (
        <div className="card">
          <p className="qtext">{q.text}</p>
          <div className="options" role="radiogroup">
            {q.options.map((o, i) => (
              <label key={i} className="option" style={choice === i ? { borderColor: "var(--accent)" } : undefined}>
                <input type="radio" name="opt" checked={choice === i} onChange={() => setChoice(i)} />
                <span>{o}</span>
              </label>
            ))}
          </div>
          <button className="btn btn-primary btn-big" disabled={choice === null || busy} onClick={submit}>{busy ? "Loading…" : idx + 1 >= total ? "Finish" : "Next"}</button>
        </div>
      )}
      {!q && busy && <p className="muted">Loading…</p>}
    </div>
  );
}
