import { db } from "./db";
import { sendEmail, unsubscribeUrl } from "./email";
import { appUrl, appUrlIsLocal } from "./auth";
import { APP_NAME, disciplineName } from "./constants";
import { activePlan, countDueReviews } from "./learning";
import { localDay, localHour } from "./time";

type U = { id: string; email: string; discipline: string | null; timezone: string; unsubscribe_token: string; last_visit_day: string | null; last_review_email_day: string | null };

export function cronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  // Without a secret, the cron endpoints only answer during local testing.
  if (!secret) return process.env.NODE_ENV !== "production" && appUrlIsLocal();
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

/** Weekly digest: the week's top use cases in the user's discipline, plus their plan progress. Run once a week. */
export async function sendWeeklyDigests(): Promise<number> {
  const users = db.prepare("SELECT * FROM users WHERE email_weekly = 1").all() as U[];
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  let n = 0;
  for (const u of users) {
    const disc = u.discipline || "general";
    const posts = db.prepare(`SELECT p.id, p.title, (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id AND r.kind = 'worked') AS worked
      FROM posts p WHERE p.status = 'published' AND p.created_at > ? AND p.discipline = ? ORDER BY worked DESC, p.created_at DESC LIMIT 5`).all(since, disc) as { id: string; title: string; worked: number }[];
    const plan = activePlan(u.id);
    const done = plan ? plan.items.filter((i) => i.completed_at).length : 0;
    const lines = posts.length ? posts.map((p) => `- ${p.title} (${p.worked} worked)\n  ${appUrl()}/library/${p.id}`).join("\n") : `No new ${disciplineName(disc).toLowerCase()} use cases this week. Share one: ${appUrl()}/library/new`;
    const planLine = plan ? `Your plan: ${done} of ${plan.items.length} lessons done. Next: ${appUrl()}/plan` : `Take the test to get your plan: ${appUrl()}/test`;
    await sendEmail({ to: u.email, kind: "weekly", subject: `${APP_NAME} weekly: top ${disciplineName(disc).toLowerCase()} use cases`, text: `Top use cases this week in ${disciplineName(disc)}:\n${lines}\n\n${planLine}`, unsubscribe: unsubscribeUrl(u.unsubscribe_token, "weekly") });
    n++;
  }
  return n;
}

/** Review reminders: run hourly. Sends from 5 pm local time, only on days with reviews due and no visit yet, at most once a day. */
export async function sendReviewReminders(now = new Date()): Promise<number> {
  const users = db.prepare("SELECT * FROM users WHERE email_review = 1").all() as U[];
  let n = 0;
  for (const u of users) {
    const today = localDay(u.timezone, now);
    if (localHour(u.timezone, now) < 17 || u.last_visit_day === today || u.last_review_email_day === today) continue;
    const due = countDueReviews(u);
    if (!due) continue;
    await sendEmail({ to: u.email, kind: "review", subject: `${due} review question${due > 1 ? "s" : ""} due today (about 1 minute)`, text: `You have ${due} quick review question${due > 1 ? "s" : ""} due. They keep what you learned from fading.\n\nStart: ${appUrl()}/plan`, unsubscribe: unsubscribeUrl(u.unsubscribe_token, "review") });
    db.prepare("UPDATE users SET last_review_email_day = ? WHERE id = ?").run(today, u.id);
    n++;
  }
  return n;
}
