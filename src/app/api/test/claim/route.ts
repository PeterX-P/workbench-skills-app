import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/api";
import { persistAttempt } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";
import { regeneratePlan } from "@/lib/learning";
import { ANON_TTL_DAYS } from "@/lib/constants";

/** Attach a finished anonymous test (from local storage) to the signed-in account. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return bad("Not signed in", 401);
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec || spec.kind !== "full" || !spec.answers.length) return bad("Invalid test");
  if (spec.startedAt && Date.now() - Date.parse(spec.startedAt) > ANON_TTL_DAYS * 86400000) return bad("Anonymous results expire after 7 days");
  const completed = spec.finishedAt && Date.parse(spec.finishedAt) <= Date.now() ? spec.finishedAt : undefined;
  const { attemptId } = persistAttempt(user.id, { ...spec, completedAt: completed });
  regeneratePlan(user.id);
  return json({ attemptId });
}
