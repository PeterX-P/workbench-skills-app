"use server";
import { getLesson } from "@/lib/content";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, destroySession } from "@/lib/auth";
import { db } from "@/lib/db";
import { DISCIPLINE_IDS } from "@/lib/constants";
import { answerReview, submitQuiz } from "@/lib/learning";

export async function setShareScores(shared: boolean) {
  const u = await requireUser();
  db.prepare("UPDATE users SET share_scores = ? WHERE id = ?").run(shared ? 1 : 0, u.id);
  revalidatePath("/", "layout");
}

export async function saveOnboarding(form: FormData) {
  const u = await requireUser();
  const discipline = String(form.get("discipline") || "");
  if (!DISCIPLINE_IDS.includes(discipline as never)) throw new Error("Choose a discipline");
  const name = String(form.get("name") || "").trim().slice(0, 80) || null;
  const tz = String(form.get("timezone") || "UTC").slice(0, 64);
  db.prepare(`UPDATE users SET name = COALESCE(?, name), discipline = ?, timezone = ?, email_monthly = ?, email_weekly = ?, email_review = ?, onboarded = 1 WHERE id = ?`)
    .run(name, discipline, tz, form.get("email_monthly") ? 1 : 0, form.get("email_weekly") ? 1 : 0, form.get("email_review") ? 1 : 0, u.id);
  const next = String(form.get("next") || "/plan");
  revalidatePath("/", "layout");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/plan");
}

export async function saveProfile(form: FormData) {
  const u = await requireUser();
  const discipline = String(form.get("discipline") || "");
  db.prepare(`UPDATE users SET name = ?, discipline = ?, bio = ?, timezone = ?, email_monthly = ?, email_weekly = ?, email_review = ?, share_scores = ? WHERE id = ?`).run(
    String(form.get("name") || "").trim().slice(0, 80) || null,
    DISCIPLINE_IDS.includes(discipline as never) ? discipline : u.discipline,
    String(form.get("bio") || "").trim().slice(0, 280) || null,
    String(form.get("timezone") || u.timezone).slice(0, 64),
    form.get("email_monthly") ? 1 : 0, form.get("email_weekly") ? 1 : 0, form.get("email_review") ? 1 : 0, form.get("share_scores") ? 1 : 0, u.id);
  revalidatePath("/profile");
}

export async function deleteAccount(form: FormData) {
  const u = await requireUser();
  if (String(form.get("confirm")) !== "DELETE") throw new Error("Type DELETE to confirm");
  db.transaction(() => {
    db.prepare("DELETE FROM reports WHERE reporter_id = ?").run(u.id);
    // Rows keyed by email address rather than user id: sent-email log, sign-in links and sign-in requests.
    db.prepare("DELETE FROM email_outbox WHERE to_email = ?").run(u.email);
    db.prepare("DELETE FROM login_tokens WHERE email = ?").run(u.email);
    db.prepare("DELETE FROM login_requests WHERE email = ?").run(u.email);
    db.prepare("DELETE FROM users WHERE id = ?").run(u.id); // cascades to every user-owned table
  })();
  await destroySession();
  redirect("/?deleted=1");
}

export async function signOut() {
  await destroySession();
  redirect("/");
}

export async function quizSubmitAction(lessonId: string, answers: Record<string, number>) {
  const u = await requireUser();
  // Only live lessons can be taken: drafts and items awaiting review don't reveal answers or count as mastered.
  const lesson = getLesson(lessonId);
  if (!lesson || lesson.status !== "active" || lesson.needs_review) return null;
  const r = submitQuiz(u, lessonId, answers);
  revalidatePath("/plan");
  return r;
}

export async function reviewAnswerAction(quizQuestionId: string, choice: number) {
  const u = await requireUser();
  return answerReview(u, quizQuestionId, choice);
}
