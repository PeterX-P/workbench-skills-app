import { db, newId, nowIso, parseJson } from "./db";
import { AREA_IDS, LEVELS, PLAN_SIZE, areaName, levelName, type Level } from "./constants";
import { liveLessons, newThisMonthRelease, getQuizQuestion, type Lesson } from "./content";
import { scoreSummary } from "./scores";
import { addDays, localDay } from "./time";

// ---------- Mastery ----------
export function masteredSet(userId: string): Set<string> {
  return new Set((db.prepare("SELECT lesson_id FROM lesson_progress WHERE user_id = ? AND mastered_at IS NOT NULL").all(userId) as { lesson_id: string }[]).map((r) => r.lesson_id));
}

// ---------- Plan generation ----------
export type PlanCandidate = { lesson: Lesson; reason: string };
export type PlanInput = {
  lessons: Lesson[];                       // live lessons
  mastered: Set<string>;
  areaScores: { area: string; score: number; level: Level }[];
  missedLessonReasons: Map<string, string>; // lesson id -> missed question topic (most recent attempt)
  newThisMonth: Set<string>;
  size?: number;
};
export type PlanOutput = { items: PlanCandidate[]; shortMessage: string | null };

const nextLevel = (l: Level): Level | null => (LEVELS[LEVELS.indexOf(l) + 1] as Level) ?? null;

/**
 * A prerequisite counts as met when it no longer exists, or when it sits below the user's current level
 * in its own area: someone the test placed at Practitioner shouldn't be blocked by a Foundation lesson
 * their plan will never offer them.
 */
export function prereqCoveredByLevel(prereqId: string, lessons: Lesson[], levels: Map<string, { level: Level }>): boolean {
  const pre = lessons.find((x) => x.id === prereqId);
  if (!pre) return true;
  const current = levels.get(pre.area)?.level;
  return !!current && LEVELS.indexOf(pre.level as Level) < LEVELS.indexOf(current);
}

/**
 * Pure plan builder (see spec section 2, "Generating the plan").
 * Priority: (a) lessons linked to missed questions, (b) other lessons at the current level, weakest area first,
 * (c) lessons new this month. Prerequisites respected, mastered lessons skipped. The weakest area makes up
 * ~40% of the plan, and no more than two lessons in a row come from the same area.
 */
export function buildPlan(input: PlanInput): PlanOutput {
  const size = input.size ?? PLAN_SIZE;
  const { lessons, mastered } = input;
  const byArea = new Map(input.areaScores.map((a) => [a.area, a]));
  const areaOrder = input.areaScores.slice().sort((a, b) => a.score - b.score).map((a) => a.area);
  const weakest = areaOrder[0];
  const rank = (area: string) => { const i = areaOrder.indexOf(area); return i < 0 ? 99 : i; };
  const eligible = lessons.filter((l) => !mastered.has(l.id) && byArea.has(l.area));

  const chosen: PlanCandidate[] = [];
  const has = (id: string) => chosen.some((c) => c.lesson.id === id);
  // A prerequisite is satisfied if it is mastered, already in the plan (it will be ordered before),
  // or below the user's tested level in its area (the test already placed them past it).
  const prereqsOk = (l: Lesson) => l.prerequisites.every((p) => mastered.has(p) || has(p) || prereqCoveredByLevel(p, lessons, byArea));
  const tryAdd = (l: Lesson, reason: string) => {
    if (has(l.id) || !prereqsOk(l)) return false;
    chosen.push({ lesson: l, reason });
    return true;
  };

  // Priority list.
  const prio: PlanCandidate[] = [];
  const seen = new Set<string>();
  const push = (l: Lesson, reason: string) => { if (!seen.has(l.id)) { seen.add(l.id); prio.push({ lesson: l, reason }); } };
  for (const l of eligible.filter((l) => input.missedLessonReasons.has(l.id)).sort((a, b) => rank(a.area) - rank(b.area)))
    push(l, `Because you missed: ${input.missedLessonReasons.get(l.id)}`);
  for (const area of areaOrder) for (const l of eligible.filter((x) => x.area === area && x.level === byArea.get(area)!.level))
    push(l, area === weakest ? `Your weakest area: ${areaName(area)} (${levelName(l.level)})` : `Builds ${areaName(area)} at ${levelName(l.level)} level`);
  for (const l of eligible.filter((x) => input.newThisMonth.has(x.id)).sort((a, b) => rank(a.area) - rank(b.area)))
    push(l, "New this month");

  // Weakest area quota (~40%), then everything else in priority order.
  const quota = Math.round(size * 0.4);
  const addLoop = (list: PlanCandidate[], limit: () => boolean) => {
    // Repeat passes so a lesson whose prerequisite gets added later can still join.
    for (let pass = 0; pass < 3; pass++) for (const c of list) { if (limit()) return; tryAdd(c.lesson, c.reason); }
  };
  const countArea = (a: string) => chosen.filter((c) => c.lesson.area === a).length;
  if (weakest) {
    addLoop(prio.filter((c) => c.lesson.area === weakest), () => countArea(weakest) >= quota || chosen.length >= size);
    // Not enough at the current level: next-level lessons in the weakest area help reach the quota.
    const nl = nextLevel(byArea.get(weakest)!.level);
    if (countArea(weakest) < quota && nl)
      addLoop(eligible.filter((l) => l.area === weakest && l.level === nl).map((l) => ({ lesson: l, reason: `Next step in your weakest area: ${areaName(weakest)} (${levelName(nl)})` })),
        () => countArea(weakest) >= quota || chosen.length >= size);
  }
  addLoop(prio.filter((c) => c.lesson.area !== weakest), () => chosen.length >= size);

  // Fallback when too few lessons are eligible: next-level lessons in the weakest areas, then other areas.
  if (chosen.length < size) {
    for (const area of areaOrder) {
      const nl = nextLevel(byArea.get(area)!.level);
      if (!nl) continue;
      addLoop(eligible.filter((l) => l.area === area && l.level === nl).map((l) => ({ lesson: l, reason: `Next level in ${areaName(area)}: ${levelName(nl)}` })), () => chosen.length >= size);
    }
  }
  if (chosen.length < size) {
    const rest = eligible.slice().sort((a, b) => rank(a.area) - rank(b.area) || LEVELS.indexOf(a.level as Level) - LEVELS.indexOf(b.level as Level));
    addLoop(rest.map((l) => ({ lesson: l, reason: `Broadens your ${areaName(l.area)} skills (${levelName(l.level)})` })), () => chosen.length >= size);
  }

  return { items: orderPlan(chosen), shortMessage: chosen.length < size ? "More lessons arrive with the monthly update." : null };
}

/** Order items: keep priority, prerequisites first, never more than two in a row from one area (best effort). */
export function orderPlan(items: PlanCandidate[]): PlanCandidate[] {
  const left = items.slice();
  const out: PlanCandidate[] = [];
  const inPlan = new Set(items.map((i) => i.lesson.id));
  while (left.length) {
    const prevTwoSame = out.length >= 2 && out[out.length - 1].lesson.area === out[out.length - 2].lesson.area ? out[out.length - 1].lesson.area : null;
    const prevArea = out.length ? out[out.length - 1].lesson.area : null;
    const ready = (c: PlanCandidate) => c.lesson.prerequisites.every((p) => !inPlan.has(p) || out.some((o) => o.lesson.id === p));
    // Prefer alternating areas; allow a pair only when nothing else is ready.
    const idx = [
      left.findIndex((c) => ready(c) && c.lesson.area !== prevArea),
      left.findIndex((c) => ready(c) && c.lesson.area !== prevTwoSame),
      left.findIndex(ready),
      0,
    ].find((i) => i >= 0)!;
    out.push(left.splice(idx, 1)[0]);
  }
  return out;
}

function planInputFor(userId: string): PlanInput | null {
  const summary = scoreSummary(userId);
  if (!summary.areas.length) return null;
  const lastAttempt = db.prepare("SELECT id FROM attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 1").get(userId) as { id: string } | undefined;
  const missed = new Map<string, string>();
  if (lastAttempt) {
    for (const r of db.prepare(`SELECT q.linked_lesson_id, q.topic FROM responses r JOIN questions q ON q.id = r.question_id WHERE r.attempt_id = ? AND r.correct = 0`).all(lastAttempt.id) as { linked_lesson_id: string; topic: string }[])
      if (!missed.has(r.linked_lesson_id)) missed.set(r.linked_lesson_id, r.topic);
  }
  const rel = newThisMonthRelease();
  const lessons = liveLessons();
  return {
    lessons, mastered: masteredSet(userId),
    areaScores: summary.areas.map((a) => ({ area: a.area, score: a.score, level: a.level })),
    missedLessonReasons: missed,
    newThisMonth: new Set(rel ? lessons.filter((l) => l.release_id === rel.id).map((l) => l.id) : []),
  };
}

export function regeneratePlan(userId: string): string | null {
  const input = planInputFor(userId);
  if (!input) return null;
  const plan = buildPlan(input);
  const id = newId("plan_");
  db.transaction(() => {
    db.prepare("UPDATE plans SET active = 0 WHERE user_id = ?").run(userId);
    db.prepare("INSERT INTO plans (id, user_id, created_at, active, short_message) VALUES (?, ?, ?, 1, ?)").run(id, userId, nowIso(), plan.shortMessage);
    const ins = db.prepare("INSERT INTO plan_items (plan_id, position, lesson_id, reason) VALUES (?, ?, ?, ?)");
    plan.items.forEach((it, i) => ins.run(id, i + 1, it.lesson.id, it.reason));
  })();
  return id;
}

export type PlanItemRow = { position: number; lesson_id: string; reason: string; completed_at: string | null; title: string; area: string; level: string };
export function activePlan(userId: string): { id: string; created_at: string; short_message: string | null; items: PlanItemRow[] } | null {
  const p = db.prepare("SELECT * FROM plans WHERE user_id = ? AND active = 1 ORDER BY created_at DESC LIMIT 1").get(userId) as { id: string; created_at: string; short_message: string | null } | undefined;
  if (!p) return null;
  const items = db.prepare(`SELECT pi.position, pi.lesson_id, pi.reason, pi.completed_at, l.title, l.area, l.level FROM plan_items pi
    JOIN lessons l ON l.id = pi.lesson_id WHERE pi.plan_id = ? ORDER BY pi.position`).all(p.id) as PlanItemRow[];
  return { ...p, items };
}

/** Insert new monthly lessons near the front of every active plan (after the current "today" lesson). */
export function insertNewLessonsIntoActivePlans(lessonIds: string[]) {
  if (!lessonIds.length) return;
  const plans = db.prepare("SELECT id, user_id FROM plans WHERE active = 1").all() as { id: string; user_id: string }[];
  const lessons = new Map(liveLessons().map((l) => [l.id, l]));
  for (const p of plans) {
    const mastered = masteredSet(p.user_id);
    const items = db.prepare("SELECT * FROM plan_items WHERE plan_id = ? ORDER BY position").all(p.id) as { position: number; lesson_id: string; reason: string; completed_at: string | null }[];
    const levels = new Map(scoreSummary(p.user_id).areas.map((a) => [a.area, { level: a.level }]));
    const all = [...lessons.values()];
    const add = lessonIds.filter((id) => lessons.has(id) && !mastered.has(id) && !items.some((i) => i.lesson_id === id)
      && lessons.get(id)!.prerequisites.every((pr) => mastered.has(pr) || items.some((i) => i.lesson_id === pr) || prereqCoveredByLevel(pr, all, levels)));
    if (!add.length) continue;
    const firstOpen = items.findIndex((i) => !i.completed_at);
    const at = firstOpen < 0 ? items.length : firstOpen + 1;
    const merged = [...items.slice(0, at), ...add.map((id) => ({ position: 0, lesson_id: id, reason: "New this month", completed_at: null })), ...items.slice(at)];
    db.transaction(() => {
      db.prepare("DELETE FROM plan_items WHERE plan_id = ?").run(p.id);
      const ins = db.prepare("INSERT INTO plan_items (plan_id, position, lesson_id, reason, completed_at) VALUES (?, ?, ?, ?, ?)");
      merged.forEach((m, i) => ins.run(p.id, i + 1, m.lesson_id, m.reason, m.completed_at));
    })();
  }
}

// ---------- Activity ----------
export function recordActivity(userId: string, tz: string) {
  db.prepare("INSERT OR IGNORE INTO activity_days (user_id, day) VALUES (?, ?)").run(userId, localDay(tz));
}

// ---------- Quiz submission ----------
export type QuizSubmitResult = { correct: number; total: number; passed: boolean; perQuestion: { id: string; correct: boolean; explanation: string; correctIndex: number }[]; planRegenerated: boolean };

export function submitQuiz(user: { id: string; timezone: string }, lessonId: string, answers: Record<string, number>): QuizSubmitResult {
  const quiz = db.prepare("SELECT id, correct, explanation, options FROM quiz_questions WHERE lesson_id = ? ORDER BY position").all(lessonId) as { id: string; correct: number; explanation: string }[];
  const per = quiz.map((q) => ({ id: q.id, correct: answers[q.id] === q.correct, explanation: q.explanation, correctIndex: q.correct }));
  const correct = per.filter((p) => p.correct).length;
  const passed = correct >= 3;
  const now = nowIso();
  const today = localDay(user.timezone);
  let planRegenerated = false;
  db.transaction(() => {
    db.prepare("INSERT INTO quiz_attempts (user_id, lesson_id, correct_count, total, passed, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(user.id, lessonId, correct, quiz.length, passed ? 1 : 0, now);
    db.prepare(`INSERT INTO lesson_progress (user_id, lesson_id, quiz_attempts, quiz_passes, mastered_at) VALUES (?, ?, 1, ?, ?)
      ON CONFLICT(user_id, lesson_id) DO UPDATE SET quiz_attempts = quiz_attempts + 1, quiz_passes = quiz_passes + excluded.quiz_passes,
      mastered_at = COALESCE(mastered_at, excluded.mastered_at)`).run(user.id, lessonId, passed ? 1 : 0, passed ? now : null);
    // Every missed quiz question is scheduled for review 1, 3 and 7 days later.
    for (const p of per.filter((x) => !x.correct)) {
      db.prepare(`INSERT INTO reviews (user_id, quiz_question_id, step, next_due, correct_reviews, status, created_at) VALUES (?, ?, 1, ?, 0, 'active', ?)
        ON CONFLICT(user_id, quiz_question_id) DO UPDATE SET step = 1, next_due = excluded.next_due, status = 'active'`).run(user.id, p.id, addDays(today, 1), now);
    }
    recordActivity(user.id, user.timezone);
    if (passed) {
      const plan = activePlan(user.id);
      if (plan) {
        db.prepare("UPDATE plan_items SET completed_at = ? WHERE plan_id = ? AND lesson_id = ? AND completed_at IS NULL").run(now, plan.id, lessonId);
      }
    }
  })();
  if (passed) {
    const plan = activePlan(user.id);
    if (plan && plan.items.length && plan.items.every((i) => i.completed_at)) { regeneratePlan(user.id); planRegenerated = true; }
  }
  return { correct, total: quiz.length, passed, perQuestion: per, planRegenerated };
}

// ---------- Spaced review ----------
// Steps: wrong -> due +1 day (step 1); correct at step 1 -> +2 days (day 3); step 2 -> +4 days (day 7); step 3 correct -> retired.
const STEP_GAP: Record<number, number> = { 1: 2, 2: 4 };
export function dueReviews(user: { id: string; timezone: string }, limit = 3) {
  const today = localDay(user.timezone);
  return db.prepare(`SELECT r.*, q.lesson_id FROM reviews r JOIN quiz_questions q ON q.id = r.quiz_question_id
    WHERE r.user_id = ? AND r.status = 'active' AND r.next_due <= ? ORDER BY r.next_due, r.created_at LIMIT ?`).all(user.id, today, limit) as
    { quiz_question_id: string; step: number; next_due: string; lesson_id: string }[];
}
export function countDueReviews(user: { id: string; timezone: string }) {
  return (db.prepare("SELECT COUNT(*) AS n FROM reviews WHERE user_id = ? AND status = 'active' AND next_due <= ?").get(user.id, localDay(user.timezone)) as { n: number }).n;
}
export function answerReview(user: { id: string; timezone: string }, quizQuestionId: string, choice: number) {
  const q = getQuizQuestion(quizQuestionId);
  const r = db.prepare("SELECT * FROM reviews WHERE user_id = ? AND quiz_question_id = ?").get(user.id, quizQuestionId) as { step: number; correct_reviews: number; status: string } | undefined;
  if (!q || !r || r.status !== "active") return null;
  const today = localDay(user.timezone);
  const correct = choice === q.correct;
  if (correct) {
    if (r.step >= 3) db.prepare("UPDATE reviews SET correct_reviews = correct_reviews + 1, status = 'retired' WHERE user_id = ? AND quiz_question_id = ?").run(user.id, quizQuestionId);
    else db.prepare("UPDATE reviews SET correct_reviews = correct_reviews + 1, step = step + 1, next_due = ? WHERE user_id = ? AND quiz_question_id = ?").run(addDays(today, STEP_GAP[r.step]), user.id, quizQuestionId);
  } else {
    db.prepare("UPDATE reviews SET step = 1, next_due = ? WHERE user_id = ? AND quiz_question_id = ?").run(addDays(today, 1), user.id, quizQuestionId);
  }
  recordActivity(user.id, user.timezone);
  return { correct, correctIndex: q.correct, explanation: q.explanation };
}

// ---------- Area retake eligibility ----------
export type RetakeOffer = { area: string; reason: string };
export function retakeOffers(userId: string): RetakeOffer[] {
  const summary = scoreSummary(userId);
  const lessons = liveLessons();
  const mastered = db.prepare("SELECT lesson_id, mastered_at FROM lesson_progress WHERE user_id = ? AND mastered_at IS NOT NULL").all(userId) as { lesson_id: string; mastered_at: string }[];
  const offers: RetakeOffer[] = [];
  for (const a of summary.areas) {
    const atLevel = lessons.filter((l) => l.area === a.area && l.level === a.level);
    const allAtLevel = atLevel.length > 0 && atLevel.every((l) => mastered.some((m) => m.lesson_id === l.id));
    const since = mastered.filter((m) => m.mastered_at > a.testedAt && lessons.find((l) => l.id === m.lesson_id)?.area === a.area).length;
    if (allAtLevel) offers.push({ area: a.area, reason: `You've mastered every ${levelName(a.level)} lesson in ${areaName(a.area)}.` });
    else if (since >= 5) offers.push({ area: a.area, reason: `You've mastered ${since} ${areaName(a.area)} lessons since your last test.` });
    else if (a.newTopics > 0) offers.push({ area: a.area, reason: `${a.newTopics} new topic${a.newTopics > 1 ? "s" : ""} in ${areaName(a.area)} since your last test.` });
  }
  return offers;
}

export function lessonExample(lesson: Lesson, discipline: string | null): { discipline: string; text: string } {
  if (discipline && lesson.examples[discipline]) return { discipline, text: lesson.examples[discipline] };
  return { discipline: "general", text: lesson.examples.general };
}

export function areaIdsInOrder() { return AREA_IDS; }
export { parseJson };
