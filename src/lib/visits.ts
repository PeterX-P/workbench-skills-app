import { db } from "./db";
import { localDay } from "./time";
import type { User } from "./auth";

/** Record that a signed-in user was active today (UTC day for metrics, local day for streaks). */
export function recordVisit(user: Pick<User, "id" | "timezone" | "last_visit_day">) {
  db.prepare("INSERT OR IGNORE INTO page_visits (user_id, day) VALUES (?, ?)").run(user.id, new Date().toISOString().slice(0, 10));
  const today = localDay(user.timezone);
  if (user.last_visit_day !== today) db.prepare("UPDATE users SET last_visit_day = ? WHERE id = ?").run(today, user.id);
}
