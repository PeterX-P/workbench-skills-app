import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/api";
import { persistAttempt, scoreTest, testLength } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";
import { regeneratePlan } from "@/lib/learning";

/** Finish a test. Signed in: save and regenerate the plan. Anonymous: score only (the client keeps the answers). */
export async function POST(req: Request) {
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec || !spec.answers.length) return bad("Invalid test state");
  if (spec.answers.length > testLength(spec.kind)) return bad("Too many answers");
  const user = await currentUser();
  if (!user) {
    if (spec.kind === "retake") return bad("Sign in to take an area retake", 401);
    return json({ result: scoreTest(spec) });
  }
  const { attemptId } = persistAttempt(user.id, { ...spec, completedAt: undefined });
  regeneratePlan(user.id);
  return json({ attemptId });
}
