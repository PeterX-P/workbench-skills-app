import { addDays, daysBetween } from "./time";

/**
 * Streak = number of active days in the current run, counted in the user's local time zone.
 * The run survives one missed day in any rolling 7-day window; a second missed day within
 * 7 days ends it. Today does not count as missed until it is over.
 */
export function computeStreak(activeDays: Iterable<string>, today: string): number {
  const days = new Set(activeDays);
  if (!days.size) return 0;
  const earliest = [...days].sort()[0];
  let count = 0;
  const misses: { day: string; countBefore: number }[] = [];
  let d = days.has(today) ? today : addDays(today, -1);
  if (days.has(today)) count++, (d = addDays(today, -1));
  while (d >= earliest) {
    if (days.has(d)) count++;
    else {
      // A second miss within 7 days reset the streak at the more recent miss.
      const recent = misses.find((m) => daysBetween(d, m.day) <= 6);
      if (recent) return recent.countBefore;
      misses.push({ day: d, countBefore: count });
    }
    d = addDays(d, -1);
  }
  return count;
}
