import { bad, json } from "@/lib/api";
import { scoreTest } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";

/** Score answers without saving (anonymous results page). */
export async function POST(req: Request) {
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec || spec.kind !== "full") return bad("Invalid test");
  return json({ result: scoreTest(spec) });
}
