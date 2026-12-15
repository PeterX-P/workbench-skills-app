import { bad } from "./api";
import { testLength, type Answer } from "./test-engine";
import { answersMatch, verifyToken, TOKEN_ERROR, type TokenPayload } from "./test-token";
import type { parseTestBody } from "./test-input";

type Spec = NonNullable<ReturnType<typeof parseTestBody>>;

/** Check a finished test: a valid token, for this kind/area/user, with an answer for every issued question. */
export function verifyFinishedTest(spec: Spec, userId: string | null): { ok: true; payload: TokenPayload; sig: string; answers: Answer[] } | { ok: false; res: Response } {
  const p = verifyToken(spec.token);
  if (!p || p.k !== spec.kind || p.a !== spec.area || (p.u && p.u !== userId)) return { ok: false, res: bad(TOKEN_ERROR, 409) };
  if (!spec.answers.length || spec.answers.length > testLength(p.k) || !answersMatch(p, spec.answers)) return { ok: false, res: bad(TOKEN_ERROR, 409) };
  return { ok: true, payload: p, sig: spec.token!.split(".")[1], answers: spec.answers };
}
