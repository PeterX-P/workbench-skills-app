import { db } from "./db";
import { AREA_IDS } from "./constants";
import { LIVE } from "./content";

const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString();
const dayStr = (t: number) => iso(t).slice(0, 10);

export function weeklyActiveUsers(weeks = 8) {
  const out: { weekEnding: string; wau: number }[] = [];
  const now = Date.now();
  for (let w = weeks - 1; w >= 0; w--) {
    const end = now - w * 7 * DAY;
    const n = (db.prepare("SELECT COUNT(DISTINCT user_id) n FROM page_visits WHERE day > ? AND day <= ?").get(dayStr(end - 7 * DAY), dayStr(end)) as { n: number }).n;
    out.push({ weekEnding: dayStr(end), wau: n });
  }
  return out;
}

/** Week-4 retention: of users who signed up in a given week, the share active on days 21–27 after signing up. */
export function week4Retention() {
  const users = db.prepare("SELECT id, created_at FROM users").all() as { id: string; created_at: string }[];
  const cohorts = new Map<string, { size: number; retained: number }>();
  const visit = db.prepare("SELECT 1 FROM page_visits WHERE user_id = ? AND day >= ? AND day <= ? LIMIT 1");
  for (const u of users) {
    const t = Date.parse(u.created_at);
    if (Date.now() - t < 28 * DAY) continue;
    const d = new Date(t); const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
    const key = dayStr(monday.getTime());
    const c = cohorts.get(key) || { size: 0, retained: 0 };
    c.size++;
    if (visit.get(u.id, dayStr(t + 21 * DAY), dayStr(t + 27 * DAY))) c.retained++;
    cohorts.set(key, c);
  }
  return [...cohorts.entries()].sort().map(([week, c]) => ({ week, ...c, rate: c.size ? c.retained / c.size : 0 }));
}

export function shareWhoPosted() {
  const total = (db.prepare("SELECT COUNT(*) n FROM users").get() as { n: number }).n;
  const posted = (db.prepare("SELECT COUNT(DISTINCT user_id) n FROM posts WHERE user_id IS NOT NULL AND is_example = 0 AND status != 'removed'").get() as { n: number }).n;
  return { total, posted, rate: total ? posted / total : 0 };
}

/** For each release: of users with a score before it, the share who took any test before the next release. */
export function retakeRateAfterRefresh() {
  const rels = db.prepare("SELECT id, title, published_at FROM releases WHERE status = 'published' ORDER BY published_at").all() as { id: string; title: string; published_at: string }[];
  return rels.map((r, i) => {
    const end = rels[i + 1]?.published_at ?? iso(Date.now() + DAY);
    const eligible = (db.prepare("SELECT COUNT(DISTINCT user_id) n FROM attempts WHERE completed_at < ?").get(r.published_at) as { n: number }).n;
    const retook = (db.prepare(`SELECT COUNT(DISTINCT a.user_id) n FROM attempts a WHERE a.completed_at >= ? AND a.completed_at < ?
      AND EXISTS (SELECT 1 FROM attempts b WHERE b.user_id = a.user_id AND b.completed_at < ?)`).get(r.published_at, end, r.published_at) as { n: number }).n;
    return { release: r.title, eligible, retook, rate: eligible ? retook / eligible : 0 };
  });
}

export function lessonPassRates() {
  return db.prepare(`SELECT l.id, l.title, COUNT(qa.id) attempts, AVG(qa.passed) rate,
      (SELECT AVG(passed) FROM quiz_attempts f WHERE f.lesson_id = l.id AND f.id = (SELECT MIN(id) FROM quiz_attempts g WHERE g.lesson_id = l.id AND g.user_id = f.user_id)) first_try
    FROM lessons l JOIN quiz_attempts qa ON qa.lesson_id = l.id GROUP BY l.id ORDER BY rate`).all() as { id: string; title: string; attempts: number; rate: number; first_try: number | null }[];
}

export function planCompletion() {
  const r = db.prepare(`SELECT COUNT(*) total, SUM(CASE WHEN done = n AND n > 0 THEN 1 ELSE 0 END) completed FROM
    (SELECT p.id, COUNT(pi.position) n, SUM(CASE WHEN pi.completed_at IS NOT NULL THEN 1 ELSE 0 END) done FROM plans p LEFT JOIN plan_items pi ON pi.plan_id = p.id GROUP BY p.id)`).get() as { total: number; completed: number | null };
  return { total: r.total, completed: r.completed ?? 0, rate: r.total ? (r.completed ?? 0) / r.total : 0 };
}

export function avgRetakeChange() {
  const rows = db.prepare(`SELECT a.area, s.score AS after,
      (SELECT s2.score FROM area_scores s2 WHERE s2.user_id = a.user_id AND s2.area = a.area AND s2.tested_at < a.completed_at ORDER BY s2.tested_at DESC, s2.id DESC LIMIT 1) AS before
    FROM attempts a JOIN area_scores s ON s.attempt_id = a.id WHERE a.kind = 'retake'`).all() as { area: string; after: number; before: number | null }[];
  return AREA_IDS.map((area) => {
    const xs = rows.filter((r) => r.area === area && r.before !== null);
    return { area, n: xs.length, avg: xs.length ? xs.reduce((s, r) => s + (r.after - r.before!), 0) / xs.length : null };
  });
}

export type QuestionStat = { id: string; area: string; difficulty: number; n: number; accuracy: number; topWrongShare: number; flag: string | null };
export function questionAccuracy(minN = 20): QuestionStat[] {
  const rows = db.prepare(`SELECT q.id, q.area, q.difficulty, q.correct AS key, COUNT(r.id) n, AVG(r.correct) acc,
      (SELECT MAX(c) FROM (SELECT COUNT(*) c FROM responses r2 WHERE r2.question_id = q.id AND r2.correct = 0 GROUP BY r2.choice)) top_wrong
    FROM questions q LEFT JOIN responses r ON r.question_id = q.id WHERE q.status = 'active' GROUP BY q.id ORDER BY acc`).all() as { id: string; area: string; difficulty: number; n: number; acc: number | null; top_wrong: number | null }[];
  return rows.map((r) => {
    const acc = r.acc ?? 0, tw = r.n ? (r.top_wrong ?? 0) / r.n : 0;
    let flag: string | null = null;
    if (r.n >= minN) {
      if (tw > acc) flag = "Possibly broken: a wrong option is chosen more often than the key";
      else if (acc > 0.9) flag = "Too easy";
      else if (acc < 0.15) flag = "Too hard";
    }
    return { id: r.id, area: r.area, difficulty: r.difficulty, n: r.n, accuracy: acc, topWrongShare: tw, flag };
  });
}

/** Per area: live questions per difficulty band, and the share of active users (30 days) with fewer than 5 unseen live questions left. */
export function bankHealth() {
  const bands = [[-2, -1], [-1, 0], [0, 1], [1, 2.01]] as const;
  const active = (db.prepare("SELECT DISTINCT user_id FROM page_visits WHERE day >= ?").all(dayStr(Date.now() - 30 * DAY)) as { user_id: string }[]).map((r) => r.user_id);
  return AREA_IDS.map((area) => {
    const qs = db.prepare(`SELECT id, difficulty FROM questions WHERE ${LIVE} AND area = ?`).all(area) as { id: string; difficulty: number }[];
    const counts = bands.map(([lo, hi]) => qs.filter((q) => q.difficulty >= lo && q.difficulty < hi).length);
    let low = 0;
    const seen = db.prepare(`SELECT COUNT(DISTINCT r.question_id) n FROM responses r JOIN questions q ON q.id = r.question_id WHERE r.user_id = ? AND q.area = ? AND q.status = 'active' AND q.needs_review = 0`);
    for (const u of active) if (qs.length - (seen.get(u, area) as { n: number }).n < 5) low++;
    return { area, total: qs.length, counts, activeUsers: active.length, lowShare: active.length ? low / active.length : 0 };
  });
}
