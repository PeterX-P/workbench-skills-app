import { bad, json } from "@/lib/api";
import { scoreTest } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";
import { verifyFinishedTest } from "@/lib/test-api";

/** Score a finished anonymous test without saving it. Only the questions the server issued can be scored. */
export async function POST(req: Request) {
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec || spec.kind !== "full") return bad("Invalid test");
  const v = verifyFinishedTest(spec, null);
  if (!v.ok) return v.res;
  return json({ result: scoreTest({ kind: "full", answers: v.answers }) });
}
