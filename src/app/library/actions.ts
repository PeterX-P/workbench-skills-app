"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db, newId, nowIso } from "@/lib/db";
import { AREA_IDS, DISCIPLINE_IDS } from "@/lib/constants";
import { LIMITS, accountAgeHours, approvedPostCount, commentsToday, containsLink, postsToday, report } from "@/lib/library";

export type FormState = { error?: string; ok?: string } | null;

export async function createPost(_prev: FormState, form: FormData): Promise<FormState> {
  const u = await requireUser();
  const g = (k: string) => String(form.get(k) || "").trim();
  const title = g("title"), discipline = g("discipline"), task = g("task"), tools = g("tools"), workflow = g("workflow"), result = g("result"), watch = g("watch_out");
  const link = g("link") || null;
  const areas = form.getAll("areas").map(String).filter((a) => AREA_IDS.includes(a as never));
  const num = (k: string) => { const v = g(k); if (!v) return null; const n = Number(v); return isFinite(n) && n >= 0 ? n * (g(`${k}_unit`) === "h" ? 60 : 1) : NaN; };
  const before = num("time_before"), after = num("time_after");
  if (!title || !task || !tools || !workflow || !result || !watch) return { error: "Fill in every required field." };
  if (!DISCIPLINE_IDS.includes(discipline as never)) return { error: "Choose a discipline." };
  if (!areas.length) return { error: "Choose at least one skill area." };
  if (Number.isNaN(before) || Number.isNaN(after)) return { error: "Times must be positive numbers." };
  if (!form.get("affiliation_ok") || !form.get("no_proprietary_ok")) return { error: "Both confirmations are required." };
  if (title.length > 140 || workflow.length > 20000) return { error: "Title or workflow is too long." };
  if (postsToday(u.id) >= LIMITS.postsPerDay) return { error: `You can post up to ${LIMITS.postsPerDay} use cases a day.` };
  if (accountAgeHours(u.created_at) < LIMITS.linkMinAgeHours && containsLink(title, task, tools, workflow, result, watch, link))
    return { error: "New accounts can't include links for the first 24 hours. Remove links and try again." };
  if (link && !/^https:\/\/\S+$/.test(link)) return { error: "The repo or snippet link must start with https://" };
  // A new account's first 2 posts are held for admin approval.
  const status = approvedPostCount(u.id) < LIMITS.heldFirstPosts ? "pending" : "published";
  const id = newId("p_");
  db.prepare(`INSERT INTO posts (id, user_id, title, discipline, areas, task, tools, workflow, link, result, time_before_min, time_after_min, watch_out, affiliation_ok, no_proprietary_ok, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`).run(id, u.id, title, discipline, JSON.stringify(areas), task, tools, workflow, link, result, before, after, watch, status, nowIso());
  revalidatePath("/library");
  redirect(`/library/${id}?posted=${status}`);
}

export async function react(postId: string, kind: "worked" | "failed") {
  const u = await requireUser();
  if (kind !== "worked" && kind !== "failed") return;
  const post = db.prepare("SELECT status FROM posts WHERE id = ?").get(postId) as { status: string } | undefined;
  if (!post || post.status !== "published") return;
  const existing = db.prepare("SELECT kind FROM reactions WHERE post_id = ? AND user_id = ?").get(postId, u.id) as { kind: string } | undefined;
  if (existing?.kind === kind) db.prepare("DELETE FROM reactions WHERE post_id = ? AND user_id = ?").run(postId, u.id);
  else db.prepare("INSERT INTO reactions (post_id, user_id, kind, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(post_id, user_id) DO UPDATE SET kind = excluded.kind").run(postId, u.id, kind, nowIso());
  revalidatePath(`/library/${postId}`);
}

export async function addComment(_prev: FormState, form: FormData): Promise<FormState> {
  const u = await requireUser();
  const postId = String(form.get("post_id")), parentId = String(form.get("parent_id") || "") || null;
  const body = String(form.get("body") || "").trim();
  if (!body) return { error: "Write a comment first." };
  if (body.length > 5000) return { error: "Comment is too long." };
  if (commentsToday(u.id) >= LIMITS.commentsPerDay) return { error: `You can post up to ${LIMITS.commentsPerDay} comments a day.` };
  if (accountAgeHours(u.created_at) < LIMITS.linkMinAgeHours && containsLink(body)) return { error: "New accounts can't include links for the first 24 hours." };
  const post = db.prepare("SELECT status FROM posts WHERE id = ?").get(postId) as { status: string } | undefined;
  if (!post || post.status !== "published") return { error: "This post isn't open for comments." };
  if (parentId) {
    const parent = db.prepare("SELECT post_id FROM comments WHERE id = ?").get(parentId) as { post_id: string } | undefined;
    if (!parent || parent.post_id !== postId) return { error: "That reply thread no longer exists." };
  }
  db.prepare("INSERT INTO comments (id, post_id, user_id, parent_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(newId("c_"), postId, u.id, parentId, body, nowIso());
  revalidatePath(`/library/${postId}`);
  return { ok: "Posted." };
}

export async function markHelpful(commentId: string) {
  const u = await requireUser();
  const c = db.prepare("SELECT c.post_id, c.helpful, p.user_id AS owner FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?").get(commentId) as { post_id: string; helpful: number; owner: string } | undefined;
  if (!c || c.owner !== u.id) return;
  db.prepare("UPDATE comments SET helpful = ? WHERE id = ?").run(c.helpful ? 0 : 1, commentId);
  revalidatePath(`/library/${c.post_id}`);
}

export async function reportContent(targetType: "post" | "comment", targetId: string, reason: string) {
  const u = await requireUser();
  report(targetType, targetId, u.id, reason || "No reason given");
  return { ok: true };
}

export async function deleteOwnPost(postId: string) {
  const u = await requireUser();
  db.prepare("DELETE FROM posts WHERE id = ? AND user_id = ?").run(postId, u.id);
  redirect("/library");
}
