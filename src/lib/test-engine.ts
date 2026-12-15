import { db, newId, nowIso } from "./db";
import { AREA_IDS, FULL_TEST_LENGTH, RETAKE_LENGTH, areaName } from "./constants";
import { liveQuestions, getQuestion, getLesson, type Question } from "./content";
import { estimateEAP, fullTestAreaSequence, selectNextItem, thetaToScore, seToPoints, overallScore, PRIOR_SD, type CandidateItem } from "./scoring";

export type Answer = { qid: string; choice: number; ms?: number; at?: string };
export type TestKind = "full" | "retake";
export type TestSpec = { kind: TestKind; area?: string | null; seed: string; answers: Answer[] };
export type PublicQuestion = { id: string; area: string; areaName: string; text: string; options: string[] };

function lastSeenMap(userId: string | null): Map<string, string> {
  const m = new Map<string, string>();
  if (!userId) return m;
  for (const r of db.prepare("SELECT question_id, MAX(answered_at) AS last FROM responses WHERE user_id = ? GROUP BY question_id").all(userId) as { question_id: string; last: string }[])
    m.set(r.question_id, r.last);
  return m;
}

export function previousTheta(userId: string, area: string): number | null {
  const r = db.prepare("SELECT theta FROM area_scores WHERE user_id = ? AND area = ? ORDER BY tested_at DESC, id DESC LIMIT 1").get(userId, area) as { theta: number } | undefined;
  return r ? r.theta : null;
}

function areaResponses(answers: Answer[], area: string, qmap: Map<string, Question>) {
  return answers.flatMap((a) => {
    const q = qmap.get(a.qid);
    return q && q.area === area ? [{ difficulty: q.difficulty, correct: a.choice === q.correct }] : [];
  });
}

function questionMap(answers: Answer[]): Map<string, Question> {
  const m = new Map<string, Question>();
  for (const a of answers) { const q = getQuestion(a.qid); if (q) m.set(q.id, q); }
  return m;
}

export function testLength(kind: TestKind) { return kind === "full" ? FULL_TEST_LENGTH : RETAKE_LENGTH; }

/**
 * Stateless next-question selection: the client sends the answers so far (kept in local storage),
 * the server recomputes theta and returns the next question without its answer key.
 */
export function nextQuestion(spec: TestSpec, userId: string | null): { done: true } | { done: false; question: PublicQuestion; index: number; total: number } {
  const total = testLength(spec.kind);
  if (spec.answers.length >= total) return { done: true };
  const qmap = questionMap(spec.answers);
  const used = new Set(spec.answers.map((a) => a.qid));
  const seen = lastSeenMap(userId);
  const live = liveQuestions();
  const pick = (area: string, selectionTheta: number) => {
    const cands: CandidateItem[] = live.filter((q) => q.area === area).map((q) => ({ id: q.id, difficulty: q.difficulty, lastSeenAt: seen.get(q.id) || null }));
    return selectNextItem(cands, selectionTheta, used);
  };

  let chosen: CandidateItem | null = null;
  if (spec.kind === "retake") {
    const area = spec.area!;
    // Selection starts from the previous theta; scoring later uses a fresh prior.
    const prev = userId ? previousTheta(userId, area) : null;
    const est = estimateEAP(areaResponses(spec.answers, area, qmap), { mean: prev ?? 0, sd: PRIOR_SD });
    chosen = pick(area, est.theta);
  } else {
    const seq = fullTestAreaSequence(AREA_IDS, total, spec.seed);
    const order = [seq[spec.answers.length], ...AREA_IDS.slice().sort((a, b) =>
      spec.answers.filter((x) => qmap.get(x.qid)?.area === a).length - spec.answers.filter((x) => qmap.get(x.qid)?.area === b).length)];
    for (const area of order) {
      const est = estimateEAP(areaResponses(spec.answers, area, qmap));
      chosen = pick(area, est.theta);
      if (chosen) break;
    }
  }
  if (!chosen) return { done: true };
  const q = live.find((x) => x.id === chosen!.id)!;
  return { done: false, index: spec.answers.length, total, question: publicQuestion(q) };
}

export function publicQuestion(q: Question): PublicQuestion {
  return { id: q.id, area: q.area, areaName: areaName(q.area), text: q.text, options: q.options };
}

export type AreaResult = { area: string; theta: number; se: number; score: number; sePoints: number; answered: number; correct: number };
export type MissedItem = { qid: string; area: string; topic: string; text: string; options: string[]; choice: number; correct: number; explanation: string; lessonId: string; lessonTitle: string | null };
export type TestResult = { kind: TestKind; area: string | null; areas: AreaResult[]; missed: MissedItem[]; answered: number };

/** Score a finished test. Both full tests and retakes use a fresh prior N(0, 1.5). */
export function scoreTest(spec: { kind: TestKind; area?: string | null; answers: Answer[] }): TestResult {
  const seen = new Set<string>();
  const answers = spec.answers.filter((a) => !seen.has(a.qid) && seen.add(a.qid));
  const qmap = questionMap(answers);
  const areas = spec.kind === "retake" ? [spec.area!] : AREA_IDS;
  const results: AreaResult[] = [];
  for (const area of areas) {
    const rs = areaResponses(answers, area, qmap);
    if (!rs.length) continue;
    const e = estimateEAP(rs);
    results.push({ area, theta: e.theta, se: e.se, score: thetaToScore(e.theta), sePoints: seToPoints(e.se), answered: rs.length, correct: rs.filter((r) => r.correct).length });
  }
  const missed: MissedItem[] = answers.flatMap((a) => {
    const q = qmap.get(a.qid);
    if (!q || a.choice === q.correct) return [];
    return [{ qid: q.id, area: q.area, topic: q.topic, text: q.text, options: q.options, choice: a.choice, correct: q.correct, explanation: q.explanation, lessonId: q.linked_lesson_id, lessonTitle: getLesson(q.linked_lesson_id)?.title ?? null }];
  });
  return { kind: spec.kind, area: spec.area ?? null, areas: results, missed, answered: answers.length };
}

/** Save a finished test (also used when anonymous results are attached to a new account). */
export function persistAttempt(userId: string, spec: { kind: TestKind; area?: string | null; answers: Answer[]; startedAt?: string; completedAt?: string; tokenSig?: string }): { attemptId: string; result: TestResult } {
  const result = scoreTest(spec);
  if (spec.tokenSig) {
    const used = db.prepare("SELECT attempt_id FROM used_test_tokens WHERE sig = ?").get(spec.tokenSig) as { attempt_id: string } | undefined;
    if (used) return { attemptId: used.attempt_id, result };
  }
  const attemptId = newId("att_");
  const completedAt = spec.completedAt || nowIso();
  db.transaction(() => {
    db.prepare("INSERT INTO attempts (id, user_id, kind, area, started_at, completed_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(attemptId, userId, spec.kind, spec.area ?? null, spec.startedAt || completedAt, completedAt);
    const insResp = db.prepare("INSERT INTO responses (user_id, attempt_id, question_id, question_version, difficulty_at_time, choice, correct, time_ms, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    const logged = new Set<string>();
    for (const a of spec.answers) {
      const q = getQuestion(a.qid);
      // One response per question, and only for the retake's own area (matches what scoreTest counts).
      if (!q || logged.has(q.id) || (spec.kind === "retake" && q.area !== spec.area)) continue;
      logged.add(q.id);
      insResp.run(userId, attemptId, q.id, q.version, q.difficulty, a.choice, a.choice === q.correct ? 1 : 0, a.ms ?? null, a.at || completedAt);
    }
    const insScore = db.prepare("INSERT INTO area_scores (user_id, attempt_id, area, theta, se, score, se_points, tested_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    for (const r of result.areas) insScore.run(userId, attemptId, r.area, r.theta, r.se, r.score, r.sePoints, completedAt);
    if (spec.tokenSig) db.prepare("INSERT INTO used_test_tokens (sig, attempt_id, created_at) VALUES (?, ?, ?)").run(spec.tokenSig, attemptId, nowIso());
    const latest = latestAreaScoreRows(userId);
    db.prepare("UPDATE attempts SET overall_score = ? WHERE id = ?").run(latest.length ? overallScore(latest.map((l) => l.score)) : null, attemptId);
  })();
  return { attemptId, result };
}

export type AreaScoreRow = { area: string; theta: number; se: number; score: number; se_points: number; tested_at: string; attempt_id: string };
export function latestAreaScoreRows(userId: string): AreaScoreRow[] {
  return db.prepare(`SELECT s.area, s.theta, s.se, s.score, s.se_points, s.tested_at, s.attempt_id FROM area_scores s
    WHERE s.id = (SELECT s2.id FROM area_scores s2 WHERE s2.user_id = s.user_id AND s2.area = s.area ORDER BY s2.tested_at DESC, s2.id DESC LIMIT 1)
    AND s.user_id = ?`).all(userId) as AreaScoreRow[];
}
