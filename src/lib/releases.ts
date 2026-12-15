import { db, newId, nowIso, parseJson } from "./db";
import { AREA_IDS, APP_NAME, SCORE_NAME, areaName } from "./constants";
import { insertNewLessonsIntoActivePlans } from "./learning";
import { sendEmail, unsubscribeUrl } from "./email";
import { appUrl } from "./auth";
import { scoreSummary } from "./scores";

export type Release = { id: string; slug: string; title: string; status: string; published_at: string | null; created_at: string };
export type Changelog = { id: string; release_id: string; title: string; body: string; featured_post_ids: string[]; needs_review: number; updated_at: string };

export const monthSlug = (d = new Date()) => d.toISOString().slice(0, 7);
export const monthTitle = (slug: string) => new Date(slug + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export function getRelease(id: string): Release | null { return (db.prepare("SELECT * FROM releases WHERE id = ?").get(id) as Release) || null; }
export function getReleaseBySlug(slug: string): Release | null { return (db.prepare("SELECT * FROM releases WHERE slug = ?").get(slug) as Release) || null; }
export function listReleases(): Release[] { return db.prepare("SELECT * FROM releases ORDER BY slug DESC").all() as Release[]; }
export function publishedReleases(): Release[] { return db.prepare("SELECT * FROM releases WHERE status = 'published' ORDER BY published_at DESC").all() as Release[]; }

export function ensureRelease(slug: string, title?: string): Release {
  const r = getReleaseBySlug(slug);
  if (r) return r;
  const id = newId("rel_");
  db.prepare("INSERT INTO releases (id, slug, title, status, created_at) VALUES (?, ?, ?, 'draft', ?)").run(id, slug, title || monthTitle(slug), nowIso());
  return getRelease(id)!;
}
/** The draft release new content goes into by default (the latest draft, or one for this month). */
export function currentDraftRelease(): Release {
  const d = db.prepare("SELECT * FROM releases WHERE status = 'draft' ORDER BY slug DESC LIMIT 1").get() as Release | undefined;
  if (d) return d;
  let slug = monthSlug();
  while (getReleaseBySlug(slug)) { const [y, m] = slug.split("-").map(Number); slug = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; }
  return ensureRelease(slug);
}

export function getChangelog(releaseId: string): Changelog | null {
  const r = db.prepare("SELECT * FROM changelog_posts WHERE release_id = ?").get(releaseId) as Record<string, unknown> | undefined;
  return r ? { ...(r as unknown as Changelog), featured_post_ids: parseJson(r.featured_post_ids as string, []) } : null;
}
export function saveChangelog(releaseId: string, title: string, body: string, featured: string[], needsReview: boolean) {
  db.prepare(`INSERT INTO changelog_posts (id, release_id, title, body, featured_post_ids, needs_review, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(release_id) DO UPDATE SET title = excluded.title, body = excluded.body, featured_post_ids = excluded.featured_post_ids, needs_review = excluded.needs_review, updated_at = excluded.updated_at`)
    .run(newId("cl_"), releaseId, title, body, JSON.stringify(featured), needsReview ? 1 : 0, nowIso());
}

/** Unfilled template placeholders look like "[Something]" not followed by "(" (which would be a link). */
export function findPlaceholders(text: string): string[] {
  return [...text.matchAll(/\[([^\]\n]{3,})\](?!\()/g)].map((m) => m[0]);
}

export type ReleaseItems = {
  newQuestions: { id: string; area: string; topic: string; needs_review: number }[];
  newLessons: { id: string; area: string; level: string; title: string; needs_review: number }[];
  retiringQuestions: { id: string; topic: string }[];
  retiringLessons: { id: string; title: string }[];
};
export function releaseItems(releaseId: string): ReleaseItems {
  return {
    newQuestions: db.prepare("SELECT id, area, topic, needs_review FROM questions WHERE release_id = ? AND status IN ('draft','active') ORDER BY area, id").all(releaseId) as ReleaseItems["newQuestions"],
    newLessons: db.prepare("SELECT id, area, level, title, needs_review FROM lessons WHERE release_id = ? AND status IN ('draft','active') ORDER BY area, level, id").all(releaseId) as ReleaseItems["newLessons"],
    retiringQuestions: db.prepare("SELECT id, topic FROM questions WHERE retire_in_release_id = ?").all(releaseId) as ReleaseItems["retiringQuestions"],
    retiringLessons: db.prepare("SELECT id, title FROM lessons WHERE retire_in_release_id = ?").all(releaseId) as ReleaseItems["retiringLessons"],
  };
}

export function publishBlockers(releaseId: string): string[] {
  const b: string[] = [];
  const items = releaseItems(releaseId);
  const cl = getChangelog(releaseId);
  if (!cl) b.push('The "What changed this month" post is missing.');
  else {
    if (cl.needs_review) b.push('The "What changed" post is flagged needs_review.');
    const ph = findPlaceholders(cl.title + "\n" + cl.body);
    if (ph.length) b.push(`The "What changed" post still has ${ph.length} unfilled placeholder${ph.length > 1 ? "s" : ""}, e.g. ${ph[0]}`);
  }
  for (const q of items.newQuestions.filter((q) => q.needs_review)) b.push(`Question ${q.id} is flagged needs_review.`);
  for (const l of items.newLessons.filter((l) => l.needs_review)) b.push(`Lesson ${l.id} is flagged needs_review.`);
  // Every new question must link to a lesson that is live or ships in this release.
  for (const q of db.prepare(`SELECT q.id, q.linked_lesson_id FROM questions q LEFT JOIN lessons l ON l.id = q.linked_lesson_id
      WHERE q.release_id = ? AND q.status = 'draft' AND (l.id IS NULL OR NOT ((l.status = 'active' AND l.needs_review = 0) OR (l.release_id = ? AND l.status = 'draft')))`).all(releaseId, releaseId) as { id: string; linked_lesson_id: string }[])
    b.push(`Question ${q.id} links to lesson ${q.linked_lesson_id}, which won't be live.`);
  return b;
}

export async function publishRelease(releaseId: string): Promise<{ ok: boolean; blockers: string[]; queued: number }> {
  const rel = getRelease(releaseId);
  if (!rel || rel.status !== "draft") return { ok: false, blockers: ["This release is not a draft."], queued: 0 };
  const blockers = publishBlockers(releaseId);
  if (blockers.length) return { ok: false, blockers, queued: 0 };
  const now = nowIso();
  const items = releaseItems(releaseId);
  db.transaction(() => {
    db.prepare("UPDATE questions SET status = 'active', date_added = ? WHERE release_id = ? AND status = 'draft'").run(now, releaseId);
    db.prepare("UPDATE lessons SET status = 'active', date_published = ? WHERE release_id = ? AND status = 'draft'").run(now, releaseId);
    db.prepare("UPDATE questions SET status = 'retired' WHERE retire_in_release_id = ?").run(releaseId);
    db.prepare("UPDATE lessons SET status = 'retired' WHERE retire_in_release_id = ?").run(releaseId);
    db.prepare("UPDATE releases SET status = 'published', published_at = ? WHERE id = ?").run(now, releaseId);
  })();
  insertNewLessonsIntoActivePlans(items.newLessons.map((l) => l.id));
  const queued = queueMonthlyRefreshEmails(releaseId);
  return { ok: true, blockers: [], queued };
}

/**
 * Publishing only queues the monthly emails (one row per opted-in user who has a score); the cron job sends
 * them in batches. A slow or failing mail server can't time out the publish, and a rerun never double-sends.
 */
function queueMonthlyRefreshEmails(releaseId: string): number {
  return db.prepare(`INSERT OR IGNORE INTO email_queue (user_id, kind, ref_id, created_at)
    SELECT u.id, 'monthly', ?, ? FROM users u WHERE u.email_monthly = 1 AND EXISTS (SELECT 1 FROM area_scores s WHERE s.user_id = u.id)`)
    .run(releaseId, nowIso()).changes;
}

function monthlyEmailFor(u: { email: string; unsubscribe_token: string; id: string }, releaseId: string) {
  const rel = getRelease(releaseId);
  if (!rel) return null;
  const s = scoreSummary(u.id);
  if (!s.areas.length) return null;
  const newAreas = [...new Set(releaseItems(releaseId).newQuestions.map((q) => q.area))];
  const areas = AREA_IDS.filter((a) => newAreas.includes(a)).map(areaName);
  const fresh = s.overallFreshness === "stale" ? "Stale" : s.overallFreshness === "aging" ? "Aging" : "Current";
  const lead = areas.length ? `New topics in ${areas.join(", ")} since your last test.` : "New lessons and a new monthly update are out.";
  return {
    to: u.email, kind: "monthly", subject: `${rel.title}: what changed, and your ${SCORE_NAME} is now ${fresh}`,
    text: `${lead} Your ${SCORE_NAME} is now ${fresh}.\n\nWhat changed this month: ${appUrl()}/whats-new/${rel.slug}\nQuick retake: ${appUrl()}/progress\n\n— ${APP_NAME}`,
    unsubscribe: unsubscribeUrl(u.unsubscribe_token, "monthly"),
  };
}

/** Send up to `limit` queued emails. Called by the hourly cron job; returns how many were sent. */
export async function sendQueuedEmails(limit = 200): Promise<{ sent: number; failed: number; remaining: number }> {
  const rows = db.prepare(`SELECT q.id, q.kind, q.ref_id, q.attempts, u.id AS user_id, u.email, u.unsubscribe_token, u.email_monthly
    FROM email_queue q JOIN users u ON u.id = q.user_id WHERE q.status = 'pending' ORDER BY q.id LIMIT ?`).all(limit) as
    { id: number; kind: string; ref_id: string; attempts: number; user_id: string; email: string; unsubscribe_token: string; email_monthly: number }[];
  let sent = 0, failed = 0;
  for (const r of rows) {
    const mail = r.kind === "monthly" && r.email_monthly ? monthlyEmailFor({ id: r.user_id, email: r.email, unsubscribe_token: r.unsubscribe_token }, r.ref_id) : null;
    if (!mail) { db.prepare("UPDATE email_queue SET status = 'sent', sent_at = ? WHERE id = ?").run(nowIso(), r.id); continue; } // nothing to send (unsubscribed meanwhile)
    const status = await sendEmail(mail);
    if (status === "failed") {
      failed++;
      db.prepare("UPDATE email_queue SET attempts = attempts + 1, status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END WHERE id = ?").run(r.id);
    } else {
      sent++;
      db.prepare("UPDATE email_queue SET status = 'sent', sent_at = ? WHERE id = ?").run(nowIso(), r.id);
    }
  }
  const remaining = (db.prepare("SELECT COUNT(*) AS n FROM email_queue WHERE status = 'pending'").get() as { n: number }).n;
  return { sent, failed, remaining };
}
