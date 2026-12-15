import { db, newId, nowIso, parseJson } from "./db";
import { OUTDATED_MONTHS } from "./constants";
import { monthsAgo } from "./time";

export type Post = {
  id: string; user_id: string | null; title: string; discipline: string; areas: string[]; task: string; tools: string; workflow: string;
  link: string | null; result: string; time_before_min: number | null; time_after_min: number | null; watch_out: string;
  is_example: number; status: string; created_at: string; author_name?: string | null; worked: number; failed: number; comments: number;
};
const rowToPost = (r: Record<string, unknown>): Post => ({ ...(r as unknown as Post), areas: parseJson(r.areas as string, []) });
export const isOutdated = (p: { created_at: string }) => monthsAgo(p.created_at) >= OUTDATED_MONTHS;

const BASE = `SELECT p.*, u.name AS author_name,
  (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id AND r.kind = 'worked') AS worked,
  (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id AND r.kind = 'failed') AS failed,
  (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'published') AS comments
  FROM posts p LEFT JOIN users u ON u.id = p.user_id`;

/** Escape LIKE wildcards so a search for "50%" or "a_b" matches those characters literally. */
export function likeEscape(s: string): string { return s.replace(/[\\%_]/g, (c) => "\\" + c); }

export type PostFilter = { discipline?: string; area?: string; tool?: string; q?: string; sort?: "new" | "worked" };
export function listPosts(f: PostFilter): Post[] {
  const where = ["p.status = 'published'"]; const args: unknown[] = [];
  if (f.discipline) { where.push("p.discipline = ?"); args.push(f.discipline); }
  if (f.area) { where.push("EXISTS (SELECT 1 FROM json_each(p.areas) WHERE value = ?)"); args.push(f.area); }
  if (f.tool) { where.push("p.tools LIKE ? ESCAPE '\\'"); args.push(`%${likeEscape(f.tool)}%`); }
  if (f.q) {
    const terms = f.q.split(/\s+/).filter(Boolean).slice(0, 6);
    for (const t of terms) {
      const cols = ["p.title", "p.task", "p.tools", "p.workflow", "p.result", "p.watch_out"];
      where.push(`(${cols.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
      args.push(...Array(cols.length).fill(`%${likeEscape(t)}%`));
    }
  }
  const order = f.sort === "worked" ? "worked DESC, p.created_at DESC" : "p.created_at DESC";
  return (db.prepare(`${BASE} WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 100`).all(...args) as Record<string, unknown>[]).map(rowToPost);
}
export function getPost(id: string): Post | null {
  const r = db.prepare(`${BASE} WHERE p.id = ?`).get(id) as Record<string, unknown> | undefined;
  return r ? rowToPost(r) : null;
}

/** Up to 3 related posts for a lesson: same area + user's discipline first, then same area any discipline; by "worked", then newest. Outdated posts skipped. */
export function relatedPosts(area: string, discipline: string | null, limit = 3): Post[] {
  const all = listPosts({ area }).filter((p) => !isOutdated(p));
  const sorter = (a: Post, b: Post) => b.worked - a.worked || b.created_at.localeCompare(a.created_at);
  const g1 = discipline ? all.filter((p) => p.discipline === discipline).sort(sorter) : [];
  const g2 = all.filter((p) => !g1.includes(p)).sort(sorter);
  return [...g1, ...g2].slice(0, limit);
}

export type CommentRow = { id: string; post_id: string; user_id: string; parent_id: string | null; body: string; helpful: number; status: string; created_at: string; author_name: string | null };
export function postComments(postId: string): CommentRow[] {
  return db.prepare("SELECT c.*, u.name AS author_name FROM comments c JOIN users u ON u.id = c.user_id WHERE c.post_id = ? AND c.status = 'published' ORDER BY c.created_at").all(postId) as CommentRow[];
}

// ---- Spam protection ----
export const LIMITS = { postsPerDay: 5, commentsPerDay: 30, heldFirstPosts: 2, linkMinAgeHours: 24 };
const LINK_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|io|net|org|ai|dev|co|app)\b/i;
export function containsLink(...texts: (string | null | undefined)[]) { return texts.some((t) => t && LINK_RE.test(t)); }
export function accountAgeHours(createdAt: string) { return (Date.now() - new Date(createdAt).getTime()) / 3600000; }
export function postsToday(userId: string) {
  return (db.prepare("SELECT COUNT(*) AS n FROM posts WHERE user_id = ? AND created_at > ?").get(userId, new Date(Date.now() - 86400000).toISOString()) as { n: number }).n;
}
export function commentsToday(userId: string) {
  return (db.prepare("SELECT COUNT(*) AS n FROM comments WHERE user_id = ? AND created_at > ?").get(userId, new Date(Date.now() - 86400000).toISOString()) as { n: number }).n;
}
export function approvedPostCount(userId: string) {
  return (db.prepare("SELECT COUNT(*) AS n FROM posts WHERE user_id = ? AND status = 'published'").get(userId) as { n: number }).n;
}

export function report(targetType: "post" | "comment", targetId: string, reporterId: string | null, reason: string) {
  db.prepare("INSERT INTO reports (target_type, target_id, reporter_id, reason, created_at) VALUES (?, ?, ?, ?, ?)").run(targetType, targetId, reporterId, reason.slice(0, 500), nowIso());
}
export { newId };
