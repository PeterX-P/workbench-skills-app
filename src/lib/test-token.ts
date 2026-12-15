import crypto from "node:crypto";
import { db } from "./db";
import type { Answer, TestKind } from "./test-engine";

/**
 * A test token is the server's signed record of which questions it issued, in order.
 * The browser keeps it with its answers (so tests stay stateless and survive sign-in), but it can't add,
 * swap or reorder questions, change when the test started, or score questions it was never shown.
 */
export type TokenPayload = {
  v: 1;
  k: TestKind;
  a: string | null;          // retake area
  s: string;                 // server-chosen seed (area order)
  u: string | null;          // user the test is bound to (retakes only; full tests may start anonymous)
  t0: string;                // started at (server time)
  t1: string;                // last question issued at (server time)
  q: string[];               // issued question ids, in order
};

function secret(): Buffer {
  if (process.env.TEST_TOKEN_SECRET) return Buffer.from(process.env.TEST_TOKEN_SECRET);
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'test_token_secret'").get() as { value: string } | undefined;
  if (row) return Buffer.from(row.value, "hex");
  const v = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('test_token_secret', ?)").run(v);
  return Buffer.from((db.prepare("SELECT value FROM app_settings WHERE key = 'test_token_secret'").get() as { value: string }).value, "hex");
}

const mac = (body: string) => crypto.createHmac("sha256", secret()).update(body).digest("base64url");

export function signToken(p: TokenPayload): string {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function verifyToken(token: unknown): TokenPayload | null {
  if (typeof token !== "string" || token.length > 4000) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expect = mac(body);
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as TokenPayload;
    return p && p.v === 1 && Array.isArray(p.q) ? p : null;
  } catch { return null; }
}

export function newPayload(kind: TestKind, area: string | null, userId: string | null): TokenPayload {
  const now = new Date().toISOString();
  return { v: 1, k: kind, a: area, s: crypto.randomBytes(8).toString("hex"), u: kind === "retake" ? userId : null, t0: now, t1: now, q: [] };
}

/** The answers must be for exactly the issued questions, in order (`pending` allows one unanswered question at the end). */
export function answersMatch(p: TokenPayload, answers: Answer[], pending = false): boolean {
  const n = answers.length;
  if (n !== p.q.length && !(pending && n === p.q.length - 1)) return false;
  return answers.every((a, i) => a.qid === p.q[i]);
}

export const TOKEN_ERROR = "This test couldn't be verified. Please start it again.";
