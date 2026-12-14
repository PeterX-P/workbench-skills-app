import { cookies } from "next/headers";
import crypto from "node:crypto";
import { db, newId, nowIso } from "./db";

const SESSION_COOKIE = "sid";
const SESSION_DAYS = 60;

export type User = {
  id: string; email: string; name: string | null; discipline: string | null; bio: string | null; timezone: string;
  is_admin: number; email_monthly: number; email_weekly: number; email_review: number; unsubscribe_token: string;
  share_token: string; share_scores: number; onboarded: number; created_at: string; last_visit_day: string | null;
};

const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const adminEmails = () => (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export function findOrCreateUser(email: string, name?: string | null): User {
  email = email.trim().toLowerCase();
  let u = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as User | undefined;
  if (!u) {
    const id = newId("u_");
    db.prepare(`INSERT INTO users (id, email, name, unsubscribe_token, share_token, is_admin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(id, email, name || null, crypto.randomBytes(16).toString("hex"), crypto.randomBytes(9).toString("base64url"), adminEmails().includes(email) ? 1 : 0, nowIso());
    u = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as User;
  } else if (adminEmails().includes(email) && !u.is_admin) {
    db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(u.id);
  }
  return u;
}

export async function createSession(userId: string) {
  const sid = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  db.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").run(hash(sid), userId, expires.toISOString());
  (await cookies()).set(SESSION_COOKIE, sid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires });
}

export async function destroySession() {
  const jar = await cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (sid) db.prepare("DELETE FROM sessions WHERE id = ?").run(hash(sid));
  jar.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const sid = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sid) return null;
  const row = db.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?").get(hash(sid), nowIso()) as User | undefined;
  return row || null;
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) {
    const { redirect } = await import("next/navigation");
    redirect("/signin");
  }
  return u!;
}
export async function requireAdmin(): Promise<User> {
  const u = await requireUser();
  if (!u.is_admin) {
    const { notFound } = await import("next/navigation");
    notFound();
  }
  return u;
}

/** Magic link: returns the raw token (emailed to the user). Valid for 30 minutes, single use. */
export function createLoginToken(email: string, nextPath?: string): string {
  const token = crypto.randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO login_tokens (token_hash, email, next_path, expires_at) VALUES (?, ?, ?, ?)")
    .run(hash(token), email.trim().toLowerCase(), nextPath || null, new Date(Date.now() + 30 * 60000).toISOString());
  return token;
}
export function consumeLoginToken(token: string): { email: string; next: string | null } | null {
  const row = db.prepare("SELECT * FROM login_tokens WHERE token_hash = ?").get(hash(token)) as { email: string; next_path: string | null; expires_at: string; used: number } | undefined;
  if (!row || row.used || row.expires_at < nowIso()) return null;
  db.prepare("UPDATE login_tokens SET used = 1 WHERE token_hash = ?").run(hash(token));
  return { email: row.email, next: row.next_path };
}

export function safeNext(p: string | null | undefined): string {
  return p && p.startsWith("/") && !p.startsWith("//") ? p : "/";
}
export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** True only when the app's public URL is on this machine (localhost / 127.0.0.1 / ::1). */
export function appUrlIsLocal(): boolean {
  try {
    const h = new URL(appUrl()).hostname;
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".localhost");
  } catch { return false; }
}

/**
 * Showing a sign-in link on the page lets whoever types an email sign in as that person, so it is only
 * allowed for local testing: no SMTP, an explicit SHOW_DEV_LOGIN_LINK=1, and an APP_URL on localhost.
 */
export function devLoginLinksEnabled(): boolean {
  return !process.env.SMTP_URL && process.env.SHOW_DEV_LOGIN_LINK === "1" && process.env.NODE_ENV !== "production" && appUrlIsLocal();
}
