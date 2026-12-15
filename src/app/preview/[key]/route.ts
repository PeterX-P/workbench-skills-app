import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSession, findOrCreateUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { databaseIsEmpty, seedLaunchContent } from "@/lib/seed";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/**
 * Private preview entry: /preview/<PREVIEW_KEY> unlocks the site and signs in as the demo admin.
 * /preview/<PREVIEW_KEY>?as=guest unlocks the site signed out (to try the test as a new visitor).
 * Only exists when PREVIEW_KEY is set.
 */
export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const want = process.env.PREVIEW_KEY;
  const { key } = await ctx.params;
  if (!want || !same(key, want)) return new NextResponse("Not found", { status: 404 });
  // The start script seeds at boot; this is a fallback so a preview is never left empty.
  if (databaseIsEmpty()) seedLaunchContent();
  const url = new URL(req.url);
  const jar = await cookies();
  jar.set("preview_key", want, { httpOnly: true, sameSite: "lax", secure: url.protocol === "https:" || process.env.NODE_ENV === "production", path: "/", maxAge: 90 * 86400 });
  if (url.searchParams.get("as") === "guest") {
    jar.delete("sid");
  } else {
    const u = findOrCreateUser("demo@preview.invalid", "Demo admin");
    if (!u.is_admin) db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(u.id);
    await createSession(u.id);
  }
  const base = process.env.APP_URL || url.origin;
  return NextResponse.redirect(new URL("/", base), 303);
}
