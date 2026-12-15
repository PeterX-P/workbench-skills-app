import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/api";
import { persistAttempt } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";
import { verifyFinishedTest } from "@/lib/test-api";
import { regeneratePlan } from "@/lib/learning";
import { ANON_TTL_DAYS } from "@/lib/constants";

/** Attach a finished anonymous test (from local storage) to the signed-in account. Claiming the same test twice returns the same attempt. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return bad("Not signed in", 401);
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec || spec.kind !== "full") return bad("Invalid test");
  const v = verifyFinishedTest(spec, user.id);
  if (!v.ok) return v.res;
  // Times come from the signed token, not the browser.
  if (Date.now() - Date.parse(v.payload.t0) > ANON_TTL_DAYS * 86400000) return bad("Anonymous results expire after 7 days", 410);
  const { attemptId } = persistAttempt(user.id, { kind: "full", answers: v.answers, startedAt: v.payload.t0, completedAt: v.payload.t1, tokenSig: v.sig });
  regeneratePlan(user.id);
  return json({ attemptId });
}
