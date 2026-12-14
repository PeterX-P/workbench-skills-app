import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/api";
import { nextQuestion } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";

export async function POST(req: Request) {
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec) return bad("Invalid test state");
  const user = await currentUser();
  if (spec.kind === "retake" && !user) return bad("Sign in to take an area retake", 401);
  return json(nextQuestion(spec, user?.id ?? null));
}
