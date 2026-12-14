import { NextResponse } from "next/server";
import { appUrl, consumeLoginToken, createSession, findOrCreateUser, safeNext } from "@/lib/auth";

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  const t = consumeLoginToken(token);
  if (!t) return NextResponse.redirect(new URL("/signin?error=expired", appUrl()));
  const user = findOrCreateUser(t.email);
  await createSession(user.id);
  const next = safeNext(t.next);
  return NextResponse.redirect(new URL(user.onboarded ? next : `/onboarding?next=${encodeURIComponent(next)}`, appUrl()));
}
