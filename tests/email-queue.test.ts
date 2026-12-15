import { describe, it, expect, beforeAll } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

describe("monthly refresh emails", () => {
  let R: typeof import("@/lib/releases");
  let D: typeof import("@/lib/db");
  beforeAll(async () => {
    process.env.DATABASE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "queue-")), "t.db");
    delete process.env.SMTP_URL;
    D = await import("@/lib/db");
    R = await import("@/lib/releases");
    const db = D.db, now = new Date().toISOString();
    const user = (id: string, monthly: number, scored: boolean) => {
      db.prepare("INSERT INTO users (id, email, unsubscribe_token, share_token, email_monthly, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, `${id}@example.com`, `t-${id}`, `s-${id}`, monthly, now);
      if (scored) {
        db.prepare("INSERT INTO attempts (id, user_id, kind, started_at, completed_at) VALUES (?, ?, 'full', ?, ?)").run(`a-${id}`, id, now, now);
        db.prepare("INSERT INTO area_scores (user_id, attempt_id, area, theta, se, score, se_points, tested_at) VALUES (?, ?, 'data', 0, 1, 50, 16, ?)").run(id, `a-${id}`, now);
      }
    };
    user("u1", 1, true); user("u2", 1, false); user("u3", 0, true);
    const rel = R.ensureRelease("2027-01");
    R.saveChangelog(rel.id, "What changed: January 2027", "Filled in.", [], false);
  });

  it("publishing queues one email per opted-in user with a score, without sending", async () => {
    const rel = R.getReleaseBySlug("2027-01")!;
    const r = await R.publishRelease(rel.id);
    expect(r.ok).toBe(true);
    expect(r.queued).toBe(1);
    expect((D.db.prepare("SELECT COUNT(*) AS n FROM email_outbox").get() as { n: number }).n).toBe(0);
  });
  it("the cron batch sends queued emails once", async () => {
    expect(await R.sendQueuedEmails()).toEqual({ sent: 1, failed: 0, remaining: 0 });
    expect(await R.sendQueuedEmails()).toEqual({ sent: 0, failed: 0, remaining: 0 });
    const out = D.db.prepare("SELECT to_email, kind FROM email_outbox").all();
    expect(out).toEqual([{ to_email: "u1@example.com", kind: "monthly" }]);
  });
});
