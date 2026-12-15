import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/api";
import { persistAttempt, scoreTest } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";
import { verifyFinishedTest } from "@/lib/test-api";
import { regeneratePlan } from "@/lib/learning";

/** Finish a test. Signed in: save and regenerate the plan. Anonymous: score only (the client keeps the answers). */
export async function POST(req: Request) {
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec || !spec.answers.length) return bad("Invalid test state");
  const user = await currentUser();
  if (!user && spec.kind === "retake") return bad("Sign in to take an area retake", 401);
  const v = verifyFinishedTest(spec, user?.id ?? null);
  if (!v.ok) return v.res;
  if (!user) return json({ result: scoreTest({ kind: v.payload.k, area: v.payload.a, answers: v.answers }) });
  const { attemptId } = persistAttempt(user.id, { kind: v.payload.k, area: v.payload.a, answers: v.answers, startedAt: v.payload.t0, tokenSig: v.sig });
  regeneratePlan(user.id);
  return json({ attemptId });
}
