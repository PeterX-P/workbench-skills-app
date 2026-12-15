import { describe, it, expect, beforeAll } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

let A: typeof import("@/lib/auth");
beforeAll(async () => {
  process.env.DATABASE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "login-")), "t.db");
  A = await import("@/lib/auth");
});

describe("sign-in links", () => {
  it("limits requests per email per hour", () => {
    for (let i = 0; i < A.LOGIN_LIMITS.perEmailPerHour; i++) expect(A.allowLoginRequest("x@example.com", `10.0.0.${i}`)).toBe(true);
    expect(A.allowLoginRequest("x@example.com", "10.0.1.1")).toBe(false);
    expect(A.allowLoginRequest("y@example.com", "10.0.1.1")).toBe(true);
  });
  it("limits requests per IP per hour", () => {
    for (let i = 0; i < A.LOGIN_LIMITS.perIpPerHour; i++) A.allowLoginRequest(`u${i}@example.com`, "10.9.9.9");
    expect(A.allowLoginRequest("fresh@example.com", "10.9.9.9")).toBe(false);
  });
  it("a link works once", () => {
    const t = A.createLoginToken("z@example.com", "/plan");
    expect(A.consumeLoginToken(t)?.email).toBe("z@example.com");
    expect(A.consumeLoginToken(t)).toBeNull();
  });
});
