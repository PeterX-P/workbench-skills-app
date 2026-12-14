import { db } from "./db";
import { AREA_IDS, levelForScore, type Level } from "./constants";
import { latestAreaScoreRows } from "./test-engine";
import { LIVE } from "./content";
import { overallScore } from "./scoring";

export type Freshness = "current" | "aging" | "stale";
/** Number of monthly releases published after a date. */
export function refreshesSince(dateIso: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM releases WHERE status = 'published' AND published_at > ?").get(dateIso) as { n: number }).n;
}
export function freshnessFor(dateIso: string): Freshness {
  const n = refreshesSince(dateIso);
  return n === 0 ? "current" : n <= 2 ? "aging" : "stale";
}
/** Questions that went live in an area after the user's last test of that area. */
export function newTopicsSince(area: string, dateIso: string): number {
  return (db.prepare(`SELECT COUNT(*) AS n FROM questions WHERE ${LIVE} AND area = ? AND date_added > ?`).get(area, dateIso) as { n: number }).n;
}

export type AreaSummary = { area: string; score: number; sePoints: number; theta: number; testedAt: string; freshness: Freshness; level: Level; newTopics: number };
export type ScoreSummary = { areas: AreaSummary[]; overall: number | null; overallDate: string | null; overallFreshness: Freshness | null };

export function scoreSummary(userId: string): ScoreSummary {
  const rows = latestAreaScoreRows(userId);
  const areas = AREA_IDS.flatMap((a) => {
    const r = rows.find((x) => x.area === a);
    return r ? [{ area: a, score: r.score, sePoints: r.se_points, theta: r.theta, testedAt: r.tested_at, freshness: freshnessFor(r.tested_at), level: levelForScore(r.score), newTopics: newTopicsSince(a, r.tested_at) }] : [];
  });
  if (!areas.length) return { areas, overall: null, overallDate: null, overallFreshness: null };
  const oldest = areas.map((a) => a.testedAt).sort()[0];
  return { areas, overall: overallScore(areas.map((a) => a.score)), overallDate: oldest, overallFreshness: freshnessFor(oldest) };
}

export type HistoryPoint = { date: string; score: number };
export function overallHistory(userId: string): HistoryPoint[] {
  return db.prepare("SELECT completed_at AS date, overall_score AS score FROM attempts WHERE user_id = ? AND overall_score IS NOT NULL ORDER BY completed_at").all(userId) as HistoryPoint[];
}
export function areaHistory(userId: string, area: string): HistoryPoint[] {
  return db.prepare("SELECT tested_at AS date, score FROM area_scores WHERE user_id = ? AND area = ? ORDER BY tested_at, id").all(userId, area) as HistoryPoint[];
}
export function asOf(dateIso: string): string {
  return new Date(dateIso).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}
