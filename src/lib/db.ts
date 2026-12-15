import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const SCHEMA = fs.readFileSync(path.join(process.cwd(), "src/lib/schema.sql"), "utf8");

declare global {
  // eslint-disable-next-line no-var
  var __db: Database.Database | undefined;
}

export function getDb(): Database.Database {
  if (!globalThis.__db) {
    const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data/app.db");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new Database(file);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.exec(SCHEMA);
    // Earlier versions stored sign-in links in the outbox; scrub any that are still there.
    db.prepare("UPDATE email_outbox SET body = ? WHERE kind = 'magic_link' AND body LIKE '%/api/auth/verify?token=%'")
      .run("[Not stored: this email contained a sign-in link. Sign-in links are never kept in the outbox.]");
    globalThis.__db = db;
  }
  return globalThis.__db;
}

export const db = new Proxy({} as Database.Database, {
  get(_t, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === "function" ? (v as Function).bind(real) : v;
  },
});

export const nowIso = () => new Date().toISOString();
export const newId = (prefix = "") => prefix + crypto.randomBytes(9).toString("base64url");
export const parseJson = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
};
