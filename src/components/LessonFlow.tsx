"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { quizSubmitAction, reviewAnswerAction } from "@/app/actions";

type Q = { id: string; text: string; options: string[] };
type LessonView = { id: string; title: string; area: string; concept: string; example: string; exampleLabel: string; tryIt: string; pitfalls: string[]; levelName: string };
type QuizResult = Awaited<ReturnType<typeof quizSubmitAction>>;

function Warmup({ reviews, onDone }: { reviews: Q[]; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [fb, setFb] = useState<{ correct: boolean; correctIndex: number; explanation: string } | null>(null);
  const [pending, start] = useTransition();
  const q = reviews[i];
  const check = () => start(async () => { const r = await reviewAnswerAction(q.id, choice!); if (r) setFb(r); });
  const next = () => { if (i + 1 >= reviews.length) onDone(); else { setI(i + 1); setChoice(null); setFb(null); } };
  return (
    <div className="card">
      <div className="spread"><div className="step-label">Warm-up review {i + 1} of {reviews.length} · about 1 min</div><button className="linkbtn small" onClick={onDone}>Skip</button></div>
      <p className="qtext">{q.text}</p>
      <div className="options">
        {q.options.map((o, k) => (
          <label key={k} className={`option ${fb ? (k === fb.correctIndex ? "correct" : k === choice ? "wrong" : "") : ""}`}>
            <input type="radio" name={`w-${q.id}`} disabled={!!fb} checked={choice === k} onChange={() => setChoice(k)} /><span>{o}</span>
          </label>
        ))}
      </div>
      {fb && <p className="small">{fb.correct ? "Correct. " : "Not quite. You'll see this one again tomorrow. "}{fb.explanation}</p>}
      {!fb ? <button className="btn btn-primary" disabled={choice === null || pending} onClick={check}>Check</button>
        : <button className="btn btn-primary" onClick={next}>{i + 1 >= reviews.length ? "Start the lesson" : "Next"}</button>}
    </div>
  );
}

export default function LessonFlow({ lesson, quiz, reviews, next }: { lesson: LessonView; quiz: Q[]; reviews: Q[]; discipline: string | null; next: { id: string; title: string } | null }) {
  const router = useRouter();
  const [warm, setWarm] = useState(reviews.length > 0);
  const [approach, setApproach] = useState("");
  const [tried, setTried] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [recap, setRecap] = useState(false);
  const [notLive, setNotLive] = useState(false);
  const alertNotLive = () => setNotLive(true);
  const [pending, start] = useTransition();
  // Display order for questions and options. The first try shows them as written; each retry reshuffles,
  // so a retry tests the ideas rather than remembered positions. Answers are always stored by original index.
  const [order, setOrder] = useState(() => quiz.map((q) => ({ id: q.id, opts: q.options.map((_, k) => k) })));

  if (warm) return <Warmup reviews={reviews} onDone={() => setWarm(false)} />;

  const saveDraft = () => {
    localStorage.setItem("usecase.draft", JSON.stringify({ areas: [lesson.area], task: lesson.tryIt, workflow: approach, lessonId: lesson.id, title: "" }));
    router.push("/library/new?draft=1");
  };
  const submit = () => start(async () => { const r = await quizSubmitAction(lesson.id, answers); if (r) setResult(r); else alertNotLive(); });
  const retry = () => {
    const shuffle = <T,>(xs: T[]) => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    setOrder((prev) => shuffle(prev).map((o) => {
      let opts = shuffle(o.opts);
      for (let t = 0; t < 5 && opts.every((k, i) => k === o.opts[i]); t++) opts = shuffle(o.opts);
      return { id: o.id, opts };
    }));
    setAnswers({}); setResult(null); setRecap(true); document.getElementById("quiz")?.scrollIntoView({ behavior: "smooth" }); };

  return (
    <>
      <div className="card"><div className="step-label">1 · Why it matters</div><p>{lesson.concept}</p></div>
      <div className="card"><div className="step-label">2 · Worked example · {lesson.exampleLabel}</div><p className="qtext">{lesson.example}</p></div>
      <div className="card">
        <div className="step-label">3 · Try it in your own AI tool</div>
        <p className="qtext">{lesson.tryIt}</p>
        <label htmlFor="approach">What you did <span className="hint">(optional, private unless you post it)</span></label>
        <textarea id="approach" value={approach} onChange={(e) => setApproach(e.target.value)} placeholder="Prompt, context you gave, what came back…" />
        <div className="row" style={{ marginTop: 8 }}>
          {!tried ? <button className="btn" onClick={() => setTried(true)}>I tried it</button> : <button className="btn" onClick={saveDraft}>Save as use-case draft</button>}
        </div>
      </div>
      <div className="card"><div className="step-label">4 · Pitfalls</div><ul>{lesson.pitfalls.map((p, i) => <li key={i}>{p}</li>)}</ul></div>
      <div className="card" id="quiz">
        <div className="step-label">5 · Quick check · pass with {Math.min(3, quiz.length)} of {quiz.length} correct</div>
        {recap && (
          <div className="notice"><strong>Recap.</strong> {lesson.concept}<ul className="small">{lesson.pitfalls.map((p, i) => <li key={i}>{p}</li>)}</ul></div>
        )}
        {order.map(({ id, opts }, n) => {
          const q = quiz.find((x) => x.id === id)!;
          const per = result?.perQuestion.find((p) => p.id === q.id);
          return (
            <div key={q.id} style={{ marginBottom: 16 }}>
              <p className="qtext"><strong>{n + 1}.</strong> {q.text}</p>
              <div className="options">
                {opts.map((k) => ({ o: q.options[k], k })).map(({ o, k }) => (
                  <label key={k} className={`option ${per ? (k === per.correctIndex ? "correct" : k === answers[q.id] ? "wrong" : "") : ""}`}>
                    <input type="radio" name={q.id} disabled={!!result} checked={answers[q.id] === k} onChange={() => setAnswers({ ...answers, [q.id]: k })} /><span>{o}</span>
                  </label>
                ))}
              </div>
              {per && <p className="small">{per.correct ? "✓ " : "✗ "}{per.explanation}</p>}
            </div>
          );
        })}
        {notLive && <div className="notice warn">This lesson isn&apos;t live yet, so its quiz can&apos;t be submitted.</div>}
        {!result && <button className="btn btn-primary btn-big" disabled={Object.keys(answers).length < quiz.length || pending} onClick={submit}>{pending ? "Checking…" : "Check answers"}</button>}
        {result && result.passed && (
          <div className="notice good">
            <strong>Passed: {result.correct} of {result.total}.</strong> Lesson mastered.{result.planRegenerated && " You finished your plan, so we built a new one from your remaining gaps."}
            {result.correct < result.total && " The question you missed comes back for review tomorrow."}
            <div className="row" style={{ marginTop: 10 }}>
              {next ? <Link className="btn btn-primary" href={`/lessons/${next.id}`}>Next: {next.title}</Link> : <Link className="btn btn-primary" href="/plan">Back to my plan</Link>}
              <Link className="btn" href="/plan">My plan</Link>
            </div>
          </div>
        )}
        {result && !result.passed && (
          <div className="notice warn">
            <strong>{result.correct} of {result.total}.</strong> Read the explanations above, then try again after a short recap. Missed questions come back in your review warm-ups.
            <div className="row" style={{ marginTop: 10 }}><button className="btn btn-primary" onClick={retry}>Recap and retry</button></div>
          </div>
        )}
      </div>
    </>
  );
}
