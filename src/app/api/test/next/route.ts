import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/api";
import { getQuestion } from "@/lib/content";
import { nextQuestion, publicQuestion, testLength } from "@/lib/test-engine";
import { parseTestBody } from "@/lib/test-input";
import { answersMatch, newPayload, signToken, verifyToken, TOKEN_ERROR } from "@/lib/test-token";

export async function POST(req: Request) {
  const spec = parseTestBody(await req.json().catch(() => null));
  if (!spec) return bad("Invalid test state");
  const user = await currentUser();
  if (spec.kind === "retake" && !user) return bad("Sign in to take an area retake", 401);

  // A new test gets a fresh server-signed token; every later step must present it.
  let p = spec.token ? verifyToken(spec.token) : null;
  if (spec.token && !p) return bad(TOKEN_ERROR, 409);
  if (!p) {
    if (spec.answers.length) return bad(TOKEN_ERROR, 409);
    p = newPayload(spec.kind, spec.area, user?.id ?? null);
  }
  if (p.k !== spec.kind || p.a !== spec.area || (p.u && p.u !== user?.id)) return bad(TOKEN_ERROR, 409);
  if (!answersMatch(p, spec.answers, true)) return bad(TOKEN_ERROR, 409);

  const total = testLength(p.k);
  // The last issued question hasn't been answered yet (e.g. after a reload): show it again.
  if (spec.answers.length === p.q.length - 1) {
    const q = getQuestion(p.q[p.q.length - 1]);
    if (!q) return bad(TOKEN_ERROR, 409);
    return json({ done: false, index: spec.answers.length, total, question: publicQuestion(q), token: spec.token });
  }
  const r = nextQuestion({ kind: p.k, area: p.a, seed: p.s, answers: spec.answers }, user?.id ?? null);
  if (r.done) return json({ done: true, token: signToken(p) });
  p.q.push(r.question.id);
  p.t1 = new Date().toISOString();
  return json({ ...r, token: signToken(p) });
}
