import { describe, it, expect } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

describe("email outbox", () => {
  it("never stores the body of a sign-in email", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "outbox-"));
    process.env.DATABASE_PATH = path.join(dir, "t.db");
    delete process.env.SMTP_URL;
    const { sendEmail, REDACTED_BODY } = await import("@/lib/email");
    const { db } = await import("@/lib/db");
    await sendEmail({ to: "a@example.com", kind: "magic_link", subject: "Sign in", text: "http://localhost:3000/api/auth/verify?token=SECRET", sensitive: true });
    await sendEmail({ to: "a@example.com", kind: "weekly", subject: "Weekly", text: "Top use cases" });
    const rows = db.prepare("SELECT kind, body FROM email_outbox ORDER BY id").all() as { kind: string; body: string }[];
    expect(rows[0].body).toBe(REDACTED_BODY);
    expect(rows.some((r) => r.body.includes("SECRET"))).toBe(false);
    expect(rows[1].body).toContain("Top use cases");
  });
});
