import { AREA_IDS } from "./constants";
import type { Answer, TestKind } from "./test-engine";

export function parseTestBody(body: unknown): { kind: TestKind; area: string | null; seed: string; answers: Answer[]; startedAt?: string; finishedAt?: string; token?: string } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const kind = b.kind === "retake" ? "retake" : b.kind === "full" ? "full" : null;
  if (!kind) return null;
  const area = typeof b.area === "string" && AREA_IDS.includes(b.area as never) ? b.area : null;
  if (kind === "retake" && !area) return null;
  if (!Array.isArray(b.answers) || b.answers.length > 40) return null;
  const answers: Answer[] = [];
  for (const a of b.answers as Record<string, unknown>[]) {
    if (typeof a?.qid !== "string" || typeof a.choice !== "number" || a.choice < 0 || a.choice > 3) return null;
    answers.push({ qid: a.qid, choice: Math.floor(a.choice), ms: typeof a.ms === "number" ? Math.max(0, Math.round(a.ms)) : undefined, at: typeof a.at === "string" && !isNaN(Date.parse(a.at)) ? new Date(a.at).toISOString() : undefined });
  }
  const iso = (v: unknown) => (typeof v === "string" && !isNaN(Date.parse(v)) ? new Date(v).toISOString() : undefined);
  return { kind, area, seed: typeof b.seed === "string" ? b.seed.slice(0, 64) : "seed", answers, startedAt: iso(b.startedAt), finishedAt: iso(b.finishedAt), token: typeof b.token === "string" ? b.token : undefined };
}
