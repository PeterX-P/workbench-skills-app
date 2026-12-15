import { NextResponse } from "next/server";
import { appUrl, consumeLoginToken, createSession, findOrCreateUser, safeNext } from "@/lib/auth";

/** Links from older emails pointed here; send them to the confirm page instead of signing in on a GET. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  return NextResponse.redirect(new URL(`/signin/confirm?token=${encodeURIComponent(token)}`, appUrl()), 303);
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const t = consumeLoginToken(String(form?.get("token") || ""));
  if (!t) return NextResponse.redirect(new URL("/signin?error=expired", appUrl()), 303);
  const user = findOrCreateUser(t.email);
  await createSession(user.id);
  const next = safeNext(t.next);
  return NextResponse.redirect(new URL(user.onboarded ? next : `/onboarding?next=${encodeURIComponent(next)}`, appUrl()), 303);
}
