"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db, nowIso } from "@/lib/db";
import { approveItem, findSimilarTestQuestions, getLesson, getQuestion, importContent, mentionsRealStandard, upsertLesson, upsertQuestion, validateLesson, validateQuestion, type LessonInput, type QuestionInput } from "@/lib/content";
import { DISCIPLINE_IDS } from "@/lib/constants";
import { currentDraftRelease, ensureRelease, findPlaceholders, getChangelog, publishRelease, saveChangelog } from "@/lib/releases";

export type AdminState = { error?: string; ok?: string; warnings?: string[] } | null;

const lessonIds = () => new Set((db.prepare("SELECT id FROM lessons").all() as { id: string }[]).map((r) => r.id));

// ---------- Import ----------
export async function importJson(_prev: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  let text = String(form.get("json") || "");
  const file = form.get("file");
  if (file && typeof file === "object" && "text" in file && (file as File).size) text = await (file as File).text();
  let parsed: { lessons?: LessonInput[]; questions?: QuestionInput[] };
  try { parsed = JSON.parse(text); } catch { return { error: "That isn't valid JSON." }; }
  const releaseId = String(form.get("release_id") || "") || currentDraftRelease().id;
  const r = importContent(parsed, { releaseId });
  if (r.errors.length) return { error: `Nothing imported. Fix these first:\n${r.errors.join("\n")}` };
  revalidatePath("/admin");
  return { ok: `Imported ${r.lessons} lessons and ${r.questions} questions into the draft release. ${r.flagged.length} flagged needs_review.`, warnings: r.warnings };
}

// ---------- Questions ----------
export async function saveQuestion(_prev: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const g = (k: string) => String(form.get(k) ?? "").trim();
  const id = g("id");
  const existing = getQuestion(id);
  const q: QuestionInput = {
    id, area: g("area"), difficulty: Number(g("difficulty")), topic: g("topic"), text: g("text"),
    disciplines: form.getAll("disciplines").map(String), options: [0, 1, 2, 3].map((i) => g(`option${i}`)),
    correct: Number(g("correct")), explanation: g("explanation"), linked_lesson_id: g("linked_lesson_id"),
    needs_review: !!form.get("needs_review"),
  };
  const errors = validateQuestion(q, lessonIds());
  if (!existing && !/^[a-z0-9-]+$/.test(id)) errors.push("Id must be lowercase letters, digits and dashes.");
  if (errors.length) return { error: errors.join("\n") };
  const status = g("status") || "draft";
  if (status === "active") {
    const l = getLesson(q.linked_lesson_id);
    if (!l || l.status !== "active" || l.needs_review) return { error: "Can't activate: the linked lesson isn't live yet. Link a live lesson or keep this as a draft in the release." };
  }
  upsertQuestion(q, { releaseId: existing?.release_id ?? currentDraftRelease().id });
  const after = getQuestion(id)!;
  db.prepare("UPDATE questions SET status = ?, date_added = CASE WHEN ? = 'active' AND date_added IS NULL THEN ? ELSE date_added END WHERE id = ?").run(status, status, nowIso(), id);
  revalidatePath("/admin/questions");
  if (!existing) redirect(`/admin/questions/${id}?saved=1`);
  return { ok: `Saved (version ${after.version}).${after.needs_review ? " Flagged needs_review: it won't go live until approved." : ""}` };
}

export async function retireQuestion(id: string, when: "now" | "release") {
  await requireAdmin();
  if (when === "now") db.prepare("UPDATE questions SET status = 'retired' WHERE id = ?").run(id);
  else db.prepare("UPDATE questions SET retire_in_release_id = ? WHERE id = ?").run(currentDraftRelease().id, id);
  revalidatePath(`/admin/questions/${id}`);
}

// ---------- Lessons ----------
export async function saveLesson(_prev: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const g = (k: string) => String(form.get(k) ?? "").trim();
  const id = g("id");
  const existing = getLesson(id);
  const examples: Record<string, string> = {};
  for (const d of DISCIPLINE_IDS) { const v = g(`example_${d}`); if (v) examples[d] = v; }
  const quiz = [0, 1, 2, 3].map((i) => ({ text: g(`quiz${i}_text`), options: [0, 1, 2, 3].map((j) => g(`quiz${i}_opt${j}`)), correct: Number(g(`quiz${i}_correct`)), explanation: g(`quiz${i}_explanation`) }))
    .filter((q) => q.text);
  const l: LessonInput = {
    id, area: g("area"), level: g("level"), title: g("title"), concept: g("concept"), examples, try_it: g("try_it"),
    pitfalls: g("pitfalls").split("\n").map((s) => s.trim()).filter(Boolean),
    prerequisites: g("prerequisites").split(",").map((s) => s.trim()).filter(Boolean), needs_review: !!form.get("needs_review"), quiz,
  };
  const errors = validateLesson(l);
  if (!existing && !/^[a-z0-9-]+$/.test(id)) errors.push("Id must be lowercase letters, digits and dashes.");
  const ids = lessonIds();
  for (const p of l.prerequisites || []) if (!ids.has(p) || p === id) errors.push(`Unknown prerequisite "${p}".`);
  if (errors.length) return { error: errors.join("\n") };
  upsertLesson(l, { releaseId: existing?.release_id ?? currentDraftRelease().id });
  const status = g("status") || "draft";
  db.prepare("UPDATE lessons SET status = ?, date_published = CASE WHEN ? = 'active' AND date_published IS NULL THEN ? ELSE date_published END WHERE id = ?").run(status, status, nowIso(), id);
  // Similarity check against all test questions.
  const warnings = l.quiz.flatMap((q, i) => findSimilarTestQuestions(q).map((s) => `Quiz question ${i + 1} looks like test question ${s.id} (${s.label}). Quiz questions must be new scenarios, not reused or paraphrased test questions.`));
  revalidatePath("/admin/lessons");
  if (!existing && !warnings.length) redirect(`/admin/lessons/${id}?saved=1`);
  const after = getLesson(id)!;
  return { ok: `Saved (version ${after.version}).${after.needs_review ? " Flagged needs_review." : ""}`, warnings };
}

export async function retireLesson(id: string, when: "now" | "release") {
  await requireAdmin();
  if (when === "now") db.prepare("UPDATE lessons SET status = 'retired' WHERE id = ?").run(id);
  else db.prepare("UPDATE lessons SET retire_in_release_id = ? WHERE id = ?").run(currentDraftRelease().id, id);
  revalidatePath(`/admin/lessons/${id}`);
}

// ---------- Review queue ----------
export async function approve(type: "question" | "lesson" | "changelog", id: string) {
  const admin = await requireAdmin();
  approveItem(type, id, admin.id);
  revalidatePath("/admin/review");
}

// ---------- Releases ----------
export async function createRelease(form: FormData) {
  await requireAdmin();
  const slug = String(form.get("slug") || "");
  if (!/^\d{4}-\d{2}$/.test(slug)) return;
  const r = ensureRelease(slug);
  redirect(`/admin/releases/${r.id}`);
}
export async function saveChangelogAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const releaseId = String(form.get("release_id"));
  const title = String(form.get("title") || "").trim(), body = String(form.get("body") || "");
  const featured = String(form.get("featured") || "").split(/[\s,]+/).filter(Boolean);
  if (!title || !body.trim()) return { error: "Title and body are required." };
  // Anything mentioning a real code or standard must be reviewed; admins can also flag it themselves.
  // A flag is only cleared by approving it in the review queue (logged), not by unticking it here.
  saveChangelog(releaseId, title, body, featured, !!form.get("needs_review") || mentionsRealStandard(title + " " + body) || !!getChangelog(releaseId)?.needs_review);
  revalidatePath(`/admin/releases/${releaseId}`);
  const ph = findPlaceholders(title + "\n" + body);
  return { ok: "Saved.", warnings: ph.length ? [`${ph.length} placeholder(s) still to fill in: ${ph.slice(0, 5).join(", ")}${ph.length > 5 ? "…" : ""}`] : [] };
}
export async function publishReleaseAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const id = String(form.get("release_id"));
  if (String(form.get("confirm")) !== "PUBLISH") return { error: "Type PUBLISH to confirm." };
  const r = await publishRelease(id);
  if (!r.ok) return { error: `Can't publish yet:\n${r.blockers.join("\n")}` };
  revalidatePath("/", "layout");
  return { ok: `Published. Monthly refresh email queued for ${r.queued} users; the hourly email job sends them.` };
}

// ---------- Moderation ----------
export async function moderatePost(id: string, decision: "approve" | "remove") {
  await requireAdmin();
  db.prepare("UPDATE posts SET status = ? WHERE id = ?").run(decision === "approve" ? "published" : "removed", id);
  revalidatePath("/admin/moderation");
}
export async function resolveReport(reportId: number, removeContent: boolean) {
  await requireAdmin();
  const r = db.prepare("SELECT * FROM reports WHERE id = ?").get(reportId) as { target_type: string; target_id: string } | undefined;
  if (!r) return;
  if (removeContent) db.prepare(`UPDATE ${r.target_type === "post" ? "posts" : "comments"} SET status = 'removed' WHERE id = ?`).run(r.target_id);
  db.prepare("UPDATE reports SET status = 'resolved' WHERE target_type = ? AND target_id = ?").run(r.target_type, r.target_id);
  revalidatePath("/admin/moderation");
}
