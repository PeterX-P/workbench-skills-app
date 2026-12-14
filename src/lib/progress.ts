import { db } from "./db";
import { computeStreak } from "./streak";
import { localDay } from "./time";

export function streakFor(user: { id: string; timezone: string }) {
  const days = (db.prepare("SELECT day FROM activity_days WHERE user_id = ?").all(user.id) as { day: string }[]).map((r) => r.day);
  return computeStreak(days, localDay(user.timezone));
}
export function lessonsMasteredCount(userId: string) {
  return (db.prepare("SELECT COUNT(*) AS n FROM lesson_progress WHERE user_id = ? AND mastered_at IS NOT NULL").get(userId) as { n: number }).n;
}
