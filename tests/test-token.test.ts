import { describe, it, expect, beforeAll } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

let T: typeof import("@/lib/test-token");
beforeAll(async () => {
  process.env.DATABASE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tok-")), "t.db");
  T = await import("@/lib/test-token");
});

describe("test tokens", () => {
  it("round-trips a signed payload", () => {
    const p = T.newPayload("full", null, null);
    p.q.push("q-a", "q-b");
    expect(T.verifyToken(T.signToken(p))?.q).toEqual(["q-a", "q-b"]);
  });
  it("rejects a token whose question list was edited", () => {
    const p = T.newPayload("full", null, null);
    p.q.push("q-easy");
    const [, sig] = T.signToken(p).split(".");
    const forged = Buffer.from(JSON.stringify({ ...p, q: ["q-hard"] })).toString("base64url");
    expect(T.verifyToken(`${forged}.${sig}`)).toBeNull();
    expect(T.verifyToken("garbage")).toBeNull();
  });
  it("only accepts answers for the issued questions, in order", () => {
    const p = T.newPayload("full", null, null);
    p.q.push("q1", "q2", "q3");
    const a = (ids: string[]) => ids.map((qid) => ({ qid, choice: 0 }));
    expect(T.answersMatch(p, a(["q1", "q2", "q3"]))).toBe(true);
    expect(T.answersMatch(p, a(["q1", "q3", "q2"]))).toBe(false);
    expect(T.answersMatch(p, a(["q1", "q2", "q9"]))).toBe(false);
    expect(T.answersMatch(p, a(["q1", "q2"]))).toBe(false);
    expect(T.answersMatch(p, a(["q1", "q2"]), true)).toBe(true); // last question still pending
  });
  it("binds retakes to the user who started them", () => {
    expect(T.newPayload("retake", "data", "u_1").u).toBe("u_1");
    expect(T.newPayload("full", null, "u_1").u).toBeNull();
  });
});
