import { db, nowIso, parseJson } from "./db";
import { AREA_IDS, DISCIPLINE_IDS, LEVELS } from "./constants";

export type QuizInput = { id?: string; text: string; options: string[]; correct: number; explanation: string };
export type LessonInput = {
  id: string; area: string; level: string; title: string; concept: string;
  examples: Record<string, string>; try_it: string; pitfalls: string[];
  prerequisites?: string[]; needs_review?: boolean; quiz: QuizInput[];
};
export type QuestionInput = {
  id: string; area: string; difficulty: number; disciplines: string[]; topic: string;
  text: string; options: string[]; correct: number; explanation: string;
  linked_lesson_id: string; needs_review?: boolean;
};

export type Question = {
  id: string; area: string; difficulty: number; disciplines: string[]; topic: string; text: string;
  options: string[]; correct: number; explanation: string; linked_lesson_id: string;
  needs_review: number; date_added: string | null; version: number; status: string;
  release_id: string | null; updated_at: string;
};
export type Lesson = {
  id: string; area: string; level: string; title: string; concept: string;
  examples: Record<string, string>; try_it: string; pitfalls: string[]; prerequisites: string[];
  needs_review: number; date_published: string | null; version: number; status: string;
  release_id: string | null; updated_at: string;
};
export type QuizQuestion = { id: string; lesson_id: string; position: number; text: string; options: string[]; correct: number; explanation: string };

// ---- Real codes and standards detection (critical content rule) ----
// Anything mentioning a real code/standard body must be human-reviewed before going live.
const STANDARD_RE = /\b(ASME|IEC|ACI|ISO|ASTM|IEEE|AISC|ANSI|NFPA|NEC|IBC|ASCE|AASHTO|API\s?(RP|Std|\d)|DIN|BS\s?EN|EN\s?\d{3,}|Eurocode|UL\s?\d+|SAE|MIL-STD|MIL-|DO-\d+|AS9100|ITAR|EAR\b|OSHA|IPC-\d+|CSA\s?[A-Z]?\d)/;
export function mentionsRealStandard(text: string): boolean {
  return STANDARD_RE.test(text);
}

// ---- Text similarity (warn when a lesson quiz question looks like a reused test question) ----
const STOP = new Set("a an the and or of to in on for with is are be by this that it as at from your you which what how when into than then its their our we they do does not can will should would use using used".split(" "));
function tokens(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9.\s]/g, " ").split(/\s+/).filter((t) => t.length > 1 && !STOP.has(t));
}
function tf(ts: string[]) { const m = new Map<string, number>(); ts.forEach((t) => m.set(t, (m.get(t) || 0) + 1)); return m; }
function cosine(a: Map<string, number>, b: Map<string, number>) {
  let dot = 0, na = 0, nb = 0;
  a.forEach((v, k) => { na += v * v; const w = b.get(k); if (w) dot += v * w; });
  b.forEach((v) => { nb += v * v; });
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
function bigrams(ts: string[]) { const s = new Set<string>(); for (let i = 0; i < ts.length - 1; i++) s.add(ts[i] + " " + ts[i + 1]); return s; }
function jaccard(a: Set<string>, b: Set<string>) { let i = 0; a.forEach((x) => { if (b.has(x)) i++; }); const u = a.size + b.size - i; return u ? i / u : 0; }
export function similarity(a: string, b: string): number {
  const ta = tokens(a), tb = tokens(b);
  return Math.max(cosine(tf(ta), tf(tb)), jaccard(bigrams(ta), bigrams(tb)) * 1.5);
}
/**
 * Paraphrases share few exact words, so two signals are checked and either one warns:
 * the whole question (text + options) and the correct answer alone. A reused scenario usually keeps
 * the same fix even when the story is reworded. Thresholds were tuned so that every paraphrase found in
 * the launch review is flagged. This is a heuristic: a warning asks an admin to look, it doesn't block.
 */
export const SIMILARITY_WARN = 0.42;
export const ANSWER_SIMILARITY_WARN = 0.44;
type MCQ = { text: string; options: string[]; correct: number };
export function quizVsTestSimilarity(quiz: MCQ, test: MCQ): { score: number; answerScore: number; warn: boolean } {
  const score = similarity(quiz.text + " " + quiz.options.join(" "), test.text + " " + test.options.join(" "));
  const answerScore = similarity(quiz.options[quiz.correct] ?? "", test.options[test.correct] ?? "");
  return { score, answerScore, warn: score >= SIMILARITY_WARN || answerScore >= ANSWER_SIMILARITY_WARN };
}
const describeSim = (r: { score: number; answerScore: number }) => `similarity ${r.score.toFixed(2)}, correct answers ${r.answerScore.toFixed(2)}`;
export function findSimilarTestQuestions(quiz: MCQ, limit = 3) {
  const qs = db.prepare("SELECT id, text, options, correct FROM questions").all() as { id: string; text: string; options: string; correct: number }[];
  return qs
    .map((q) => ({ id: q.id, text: q.text, ...quizVsTestSimilarity(quiz, { text: q.text, options: parseJson<string[]>(q.options, []), correct: q.correct }) }))
    .filter((r) => r.warn)
    .sort((x, y) => Math.max(y.score, y.answerScore) - Math.max(x.score, x.answerScore))
    .slice(0, limit)
    .map((r) => ({ ...r, label: describeSim(r) }));
}

// ---- Validation ----
function checkOptions(prefix: string, options: unknown, correct: unknown, errors: string[]) {
  if (!Array.isArray(options) || options.length !== 4 || options.some((o) => typeof o !== "string" || !o.trim()))
    errors.push(`${prefix}: needs exactly 4 non-empty options`);
  if (typeof correct !== "number" || correct < 0 || correct > 3 || !Number.isInteger(correct))
    errors.push(`${prefix}: correct must be an index 0-3`);
}
export function validateLesson(l: LessonInput): string[] {
  const e: string[] = [];
  const p = `Lesson ${l.id || "(no id)"}`;
  if (!l.id) e.push(`${p}: missing id`);
  if (!AREA_IDS.includes(l.area as never)) e.push(`${p}: unknown area "${l.area}"`);
  if (!LEVELS.includes(l.level as never)) e.push(`${p}: unknown level "${l.level}"`);
  for (const f of ["title", "concept", "try_it"] as const) if (!l[f]?.trim()) e.push(`${p}: missing ${f}`);
  if (!l.examples?.general?.trim()) e.push(`${p}: needs a general worked example`);
  for (const k of Object.keys(l.examples || {})) if (!DISCIPLINE_IDS.includes(k as never)) e.push(`${p}: unknown discipline example "${k}"`);
  if (!Array.isArray(l.pitfalls) || !l.pitfalls.length) e.push(`${p}: needs at least one pitfall`);
  if (!Array.isArray(l.quiz) || l.quiz.length < 3 || l.quiz.length > 4) e.push(`${p}: quiz needs 3-4 questions`);
  (l.quiz || []).forEach((q, i) => {
    if (!q.text?.trim()) e.push(`${p} quiz ${i + 1}: missing text`);
    if (!q.explanation?.trim()) e.push(`${p} quiz ${i + 1}: missing explanation`);
    checkOptions(`${p} quiz ${i + 1}`, q.options, q.correct, e);
  });
  return e;
}
export function validateQuestion(q: QuestionInput, lessonIds: Set<string>): string[] {
  const e: string[] = [];
  const p = `Question ${q.id || "(no id)"}`;
  if (!q.id) e.push(`${p}: missing id`);
  if (!AREA_IDS.includes(q.area as never)) e.push(`${p}: unknown area "${q.area}"`);
  if (typeof q.difficulty !== "number" || q.difficulty < -2 || q.difficulty > 2) e.push(`${p}: difficulty must be between -2.0 and +2.0`);
  if (!Array.isArray(q.disciplines) || !q.disciplines.length) e.push(`${p}: needs discipline tags`);
  else for (const d of q.disciplines) if (!DISCIPLINE_IDS.includes(d as never)) e.push(`${p}: unknown discipline "${d}"`);
  for (const f of ["text", "explanation", "topic"] as const) if (!q[f]?.trim()) e.push(`${p}: missing ${f}`);
  checkOptions(p, q.options, q.correct, e);
  if (!q.linked_lesson_id) e.push(`${p}: linked_lesson_id is required`);
  else if (!lessonIds.has(q.linked_lesson_id)) e.push(`${p}: linked lesson "${q.linked_lesson_id}" does not exist`);
  return e;
}

// ---- Upserts ----
function lessonFlag(l: LessonInput) {
  const all = [l.title, l.concept, l.try_it, ...Object.values(l.examples || {}), ...(l.pitfalls || []),
    ...(l.quiz || []).flatMap((q) => [q.text, q.explanation, ...q.options])].join(" ");
  return l.needs_review || mentionsRealStandard(all) ? 1 : 0;
}
function questionFlag(q: QuestionInput) {
  return q.needs_review || mentionsRealStandard([q.text, q.explanation, ...q.options].join(" ")) ? 1 : 0;
}

/** Upsert a lesson and its quiz. New items join `releaseId` as drafts; existing items keep status and get a version bump if changed. */
export function upsertLesson(l: LessonInput, opts: { releaseId: string | null; status?: string }) {
  const existing = db.prepare("SELECT * FROM lessons WHERE id = ?").get(l.id) as Record<string, unknown> | undefined;
  // A flag is only ever cleared by an approval in the review queue (which is logged), never by an edit or import.
  const flag = lessonFlag(l) || (existing?.needs_review ? 1 : 0);
  const fields = {
    area: l.area, level: l.level, title: l.title, concept: l.concept,
    examples: JSON.stringify(l.examples), try_it: l.try_it, pitfalls: JSON.stringify(l.pitfalls),
    prerequisites: JSON.stringify(l.prerequisites || []),
  };
  const now = nowIso();
  if (!existing) {
    db.prepare(`INSERT INTO lessons (id, area, level, title, concept, examples, try_it, pitfalls, prerequisites, needs_review, status, release_id, date_published, updated_at)
      VALUES (@id, @area, @level, @title, @concept, @examples, @try_it, @pitfalls, @prerequisites, @needs_review, @status, @release_id, @date_published, @updated_at)`)
      .run({ id: l.id, ...fields, needs_review: flag, status: opts.status || "draft", release_id: opts.releaseId,
        date_published: opts.status === "active" ? now : null, updated_at: now });
  } else {
    const oldQuiz = JSON.stringify(db.prepare("SELECT text, options, correct, explanation FROM quiz_questions WHERE lesson_id = ? ORDER BY position").all(l.id));
    const newQuiz = JSON.stringify(l.quiz.map((q) => ({ text: q.text, options: JSON.stringify(q.options), correct: q.correct, explanation: q.explanation })));
    const changed = Object.entries(fields).some(([k, v]) => existing[k] !== v) || oldQuiz !== newQuiz;
    if (changed) {
      // Any content change sends flagged items back through review.
      db.prepare(`UPDATE lessons SET area=@area, level=@level, title=@title, concept=@concept, examples=@examples, try_it=@try_it,
        pitfalls=@pitfalls, prerequisites=@prerequisites, needs_review=@needs_review, version=version+1, updated_at=@updated_at WHERE id=@id`)
        .run({ id: l.id, ...fields, needs_review: flag, updated_at: now });
    } else if (flag && !existing.needs_review) {
      db.prepare("UPDATE lessons SET needs_review = 1, updated_at = ? WHERE id = ?").run(now, l.id);
    }
  }
  // Quiz questions: keep stable ids (lessonId-q1..) so review records survive edits.
  db.prepare("DELETE FROM quiz_questions WHERE lesson_id = ? AND position > ?").run(l.id, l.quiz.length);
  const up = db.prepare(`INSERT INTO quiz_questions (id, lesson_id, position, text, options, correct, explanation)
    VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET text=excluded.text, options=excluded.options, correct=excluded.correct, explanation=excluded.explanation, position=excluded.position`);
  l.quiz.forEach((q, i) => up.run(`${l.id}-q${i + 1}`, l.id, i + 1, q.text, JSON.stringify(q.options), q.correct, q.explanation));
}

export function upsertQuestion(q: QuestionInput, opts: { releaseId: string | null; status?: string }) {
  const existing = db.prepare("SELECT * FROM questions WHERE id = ?").get(q.id) as Record<string, unknown> | undefined;
  // A flag is only ever cleared by an approval in the review queue (which is logged), never by an edit or import.
  const flag = questionFlag(q) || (existing?.needs_review ? 1 : 0);
  const fields = {
    area: q.area, difficulty: q.difficulty, disciplines: JSON.stringify(q.disciplines), topic: q.topic, text: q.text,
    options: JSON.stringify(q.options), correct: q.correct, explanation: q.explanation, linked_lesson_id: q.linked_lesson_id,
  };
  const now = nowIso();
  if (!existing) {
    db.prepare(`INSERT INTO questions (id, area, difficulty, disciplines, topic, text, options, correct, explanation, linked_lesson_id, needs_review, status, release_id, date_added, updated_at)
      VALUES (@id, @area, @difficulty, @disciplines, @topic, @text, @options, @correct, @explanation, @linked_lesson_id, @needs_review, @status, @release_id, @date_added, @updated_at)`)
      .run({ id: q.id, ...fields, needs_review: flag, status: opts.status || "draft", release_id: opts.releaseId,
        date_added: opts.status === "active" ? now : null, updated_at: now });
  } else {
    const changed = Object.entries(fields).some(([k, v]) => existing[k] !== v);
    if (changed) {
      db.prepare(`UPDATE questions SET area=@area, difficulty=@difficulty, disciplines=@disciplines, topic=@topic, text=@text, options=@options,
        correct=@correct, explanation=@explanation, linked_lesson_id=@linked_lesson_id, needs_review=@needs_review, version=version+1, updated_at=@updated_at WHERE id=@id`)
        .run({ id: q.id, ...fields, needs_review: flag, updated_at: now });
    } else if (flag && !existing.needs_review) {
      db.prepare("UPDATE questions SET needs_review = 1, updated_at = ? WHERE id = ?").run(now, q.id);
    }
  }
}

export type ImportResult = { errors: string[]; warnings: string[]; lessons: number; questions: number; flagged: string[] };

/** Bulk import from JSON ({lessons:[], questions:[]}). All-or-nothing. */
export function importContent(json: { lessons?: LessonInput[]; questions?: QuestionInput[] }, opts: { releaseId: string | null; status?: string }): ImportResult {
  const lessons = json.lessons || [], questions = json.questions || [];
  const errors: string[] = [], warnings: string[] = [], flagged: string[] = [];
  const lessonIds = new Set<string>((db.prepare("SELECT id FROM lessons").all() as { id: string }[]).map((r) => r.id));
  lessons.forEach((l) => lessonIds.add(l.id));
  lessons.forEach((l) => errors.push(...validateLesson(l)));
  questions.forEach((q) => errors.push(...validateQuestion(q, lessonIds)));
  for (const l of lessons) for (const p of l.prerequisites || []) if (!lessonIds.has(p)) errors.push(`Lesson ${l.id}: prerequisite "${p}" does not exist`);
  const dupes = (arr: { id: string }[]) => arr.map((x) => x.id).filter((id, i, a) => a.indexOf(id) !== i);
  dupes(lessons).forEach((id) => errors.push(`Duplicate lesson id ${id}`));
  dupes(questions).forEach((id) => errors.push(`Duplicate question id ${id}`));
  if (errors.length) return { errors, warnings, lessons: 0, questions: 0, flagged };

  // Similarity check of lesson quiz questions against all test questions (existing + incoming).
  const tests: ({ id: string } & MCQ)[] = [
    ...(db.prepare("SELECT id, text, options, correct FROM questions").all() as { id: string; text: string; options: string; correct: number }[])
      .filter((q) => !questions.some((n) => n.id === q.id))
      .map((q) => ({ id: q.id, text: q.text, options: parseJson<string[]>(q.options, []), correct: q.correct })),
    ...questions.map((q) => ({ id: q.id, text: q.text, options: q.options, correct: q.correct })),
  ];
  for (const l of lessons) l.quiz.forEach((qq, i) => {
    for (const t of tests) {
      const r = quizVsTestSimilarity(qq, t);
      if (r.warn) warnings.push(`Lesson ${l.id} quiz ${i + 1} looks similar to test question ${t.id} (${describeSim(r)}). Quiz questions must be new scenarios, not reused or paraphrased test questions.`);
    }
  });

  db.transaction(() => {
    lessons.forEach((l) => { upsertLesson(l, opts); if (lessonFlag(l)) flagged.push(l.id); });
    questions.forEach((q) => { upsertQuestion(q, opts); if (questionFlag(q)) flagged.push(q.id); });
  })();
  return { errors, warnings, lessons: lessons.length, questions: questions.length, flagged };
}

// ---- Reads ----
const rowToQuestion = (r: Record<string, unknown>): Question => ({
  ...(r as unknown as Question), disciplines: parseJson(r.disciplines as string, []), options: parseJson(r.options as string, []),
});
const rowToLesson = (r: Record<string, unknown>): Lesson => ({
  ...(r as unknown as Lesson), examples: parseJson(r.examples as string, {}), pitfalls: parseJson(r.pitfalls as string, []),
  prerequisites: parseJson(r.prerequisites as string, []),
});

/** Live = active and approved (not waiting on review). */
export const LIVE = "status = 'active' AND needs_review = 0";

export function liveQuestions(area?: string): Question[] {
  const rows = area
    ? db.prepare(`SELECT * FROM questions WHERE ${LIVE} AND area = ?`).all(area)
    : db.prepare(`SELECT * FROM questions WHERE ${LIVE}`).all();
  return (rows as Record<string, unknown>[]).map(rowToQuestion);
}
export function getQuestion(id: string): Question | null {
  const r = db.prepare("SELECT * FROM questions WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? rowToQuestion(r) : null;
}
export function allQuestions(): Question[] {
  return (db.prepare("SELECT * FROM questions ORDER BY area, difficulty").all() as Record<string, unknown>[]).map(rowToQuestion);
}
export function liveLessons(): Lesson[] {
  return (db.prepare(`SELECT * FROM lessons WHERE ${LIVE} ORDER BY area, level, id`).all() as Record<string, unknown>[]).map(rowToLesson);
}
export function allLessons(): Lesson[] {
  return (db.prepare("SELECT * FROM lessons ORDER BY area, level, id").all() as Record<string, unknown>[]).map(rowToLesson);
}
export function getLesson(id: string): Lesson | null {
  const r = db.prepare("SELECT * FROM lessons WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? rowToLesson(r) : null;
}
export function getQuiz(lessonId: string): QuizQuestion[] {
  return (db.prepare("SELECT * FROM quiz_questions WHERE lesson_id = ? ORDER BY position").all(lessonId) as Record<string, unknown>[])
    .map((r) => ({ ...(r as unknown as QuizQuestion), options: parseJson(r.options as string, []) }));
}
export function getQuizQuestion(id: string): QuizQuestion | null {
  const r = db.prepare("SELECT * FROM quiz_questions WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? { ...(r as unknown as QuizQuestion), options: parseJson(r.options as string, []) } : null;
}

/** The latest published release; its content is "new this month" until the next one. */
export function latestRelease(): { id: string; slug: string; title: string; published_at: string } | null {
  return (db.prepare("SELECT * FROM releases WHERE status = 'published' ORDER BY published_at DESC LIMIT 1").get() as never) || null;
}
/** The release whose content counts as "new this month". The very first (launch) release is the baseline, not "new". */
export function newThisMonthRelease() {
  const n = (db.prepare("SELECT COUNT(*) AS n FROM releases WHERE status = 'published'").get() as { n: number }).n;
  return n > 1 ? latestRelease() : null;
}
export function isNewThisMonth(item: { release_id: string | null }) {
  const r = newThisMonthRelease();
  return !!r && item.release_id === r.id;
}

/** Approve or edit actions used by the admin review queue. */
export function approveItem(type: "question" | "lesson" | "changelog", id: string, adminId: string) {
  const table = type === "question" ? "questions" : type === "lesson" ? "lessons" : "changelog_posts";
  db.prepare(`UPDATE ${table} SET needs_review = 0 WHERE id = ?`).run(id);
  db.prepare("INSERT INTO review_log (item_type, item_id, action, admin_id, created_at) VALUES (?, ?, 'approved', ?, ?)").run(type, id, adminId, nowIso());
}
