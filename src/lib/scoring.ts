/**
 * Scoring module: Rasch (1PL IRT) with a grid-based EAP estimate.
 * All scoring logic lives here so it can be swapped for full IRT calibration later.
 * Pure functions only: no database access.
 */

export const PRIOR_MEAN = 0;
export const PRIOR_SD = 1.5;
export const GRID_MIN = -3;
export const GRID_MAX = 3;
export const GRID_STEP = 0.05;
export const POINTS_PER_THETA = 16.67;

const GRID: number[] = (() => {
  const g: number[] = [];
  const n = Math.round((GRID_MAX - GRID_MIN) / GRID_STEP);
  for (let i = 0; i <= n; i++) g.push(+(GRID_MIN + i * GRID_STEP).toFixed(4));
  return g;
})();

export type ItemResponse = { difficulty: number; correct: boolean };
export type Estimate = { theta: number; se: number };

/** Probability of a correct answer under the Rasch model. */
export function pCorrect(theta: number, difficulty: number): number {
  return 1 / (1 + Math.exp(-(theta - difficulty)));
}

/** Grid EAP estimate. SE = posterior standard deviation. */
export function estimateEAP(responses: ItemResponse[], prior: { mean: number; sd: number } = { mean: PRIOR_MEAN, sd: PRIOR_SD }): Estimate {
  const logPost = GRID.map((t) => {
    let lp = -0.5 * ((t - prior.mean) / prior.sd) ** 2;
    for (const r of responses) {
      const p = pCorrect(t, r.difficulty);
      lp += Math.log(r.correct ? p : 1 - p);
    }
    return lp;
  });
  const max = Math.max(...logPost);
  const w = logPost.map((l) => Math.exp(l - max));
  const sum = w.reduce((a, b) => a + b, 0);
  const mean = w.reduce((a, wi, i) => a + wi * GRID[i], 0) / sum;
  const variance = w.reduce((a, wi, i) => a + wi * (GRID[i] - mean) ** 2, 0) / sum;
  return { theta: mean, se: Math.sqrt(variance) };
}

export function thetaToScore(theta: number): number {
  return Math.min(100, Math.max(0, Math.round(50 + POINTS_PER_THETA * theta)));
}
export function seToPoints(se: number): number {
  return +(POINTS_PER_THETA * se).toFixed(1);
}

/** Overall score = average of the latest area scores. */
export function overallScore(areaScores: number[]): number {
  if (!areaScores.length) return 0;
  return Math.round(areaScores.reduce((a, b) => a + b, 0) / areaScores.length);
}

export type CandidateItem = { id: string; difficulty: number; lastSeenAt: string | null };
export const RESEEN_AFTER_DAYS = 60;

/**
 * Pick the next item for an area.
 * Order: (1) never-seen items, (2) items last seen more than 60 days ago, least recently seen first.
 * Within a group, the item with difficulty closest to theta. Items already used in this test are excluded.
 */
export function selectNextItem(candidates: CandidateItem[], theta: number, usedInThisTest: Set<string>, now = new Date()): CandidateItem | null {
  const avail = candidates.filter((c) => !usedInThisTest.has(c.id));
  const closest = (xs: CandidateItem[]) =>
    xs.slice().sort((a, b) => Math.abs(a.difficulty - theta) - Math.abs(b.difficulty - theta) || a.id.localeCompare(b.id))[0] ?? null;
  const unseen = avail.filter((c) => !c.lastSeenAt);
  if (unseen.length) return closest(unseen);
  const cutoff = now.getTime() - RESEEN_AFTER_DAYS * 86400000;
  const old = avail.filter((c) => c.lastSeenAt && new Date(c.lastSeenAt).getTime() < cutoff);
  if (!old.length) return null;
  // least recently seen first; break ties by closeness to theta
  old.sort((a, b) => new Date(a.lastSeenAt!).getTime() - new Date(b.lastSeenAt!).getTime() || Math.abs(a.difficulty - theta) - Math.abs(b.difficulty - theta));
  return old[0];
}

/** Deterministic PRNG from a string seed (so a stateless server gives the same order for the same test). */
export function seededRandom(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * Area order for a full test: ~20 questions, 3-4 per area, interleaved so no area comes in a block
 * (never the same area twice in a row).
 */
export function fullTestAreaSequence(areas: string[], total: number, seed: string): string[] {
  const rnd = seededRandom(seed);
  const shuffled = areas.slice().sort(() => rnd() - 0.5);
  const base = Math.floor(total / areas.length), extra = total % areas.length;
  const counts = new Map(shuffled.map((a, i) => [a, base + (i < extra ? 1 : 0)]));
  const seq: string[] = [];
  // Round-robin rounds, each round in a fresh random order, avoiding a repeat at round boundaries.
  while (seq.length < total) {
    const round = shuffled.filter((a) => (counts.get(a) || 0) > 0).sort(() => rnd() - 0.5);
    if (round.length > 1 && round[0] === seq[seq.length - 1]) round.push(round.shift()!);
    for (const a of round) { seq.push(a); counts.set(a, counts.get(a)! - 1); }
  }
  return seq;
}

export type RetakeComparison = { before: number; after: number; delta: number; verdict: "up" | "down" | "same" };
/** A change smaller than the larger of the two SEs (in points) is shown as "about the same". */
export function compareRetake(before: { score: number; sePoints: number }, after: { score: number; sePoints: number }): RetakeComparison {
  const delta = after.score - before.score;
  const noise = Math.max(before.sePoints, after.sePoints);
  return { before: before.score, after: after.score, delta, verdict: Math.abs(delta) < noise ? "same" : delta > 0 ? "up" : "down" };
}
