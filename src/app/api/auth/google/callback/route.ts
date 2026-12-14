import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appUrl, createSession, findOrCreateUser, safeNext } from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const [state, nextRaw] = (jar.get("oauth_state")?.value || "").split("|");
  jar.delete("oauth_state");
  if (!state || url.searchParams.get("state") !== state) return NextResponse.redirect(new URL("/signin?error=google", appUrl()));
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: url.searchParams.get("code") || "", client_id: process.env.GOOGLE_CLIENT_ID || "", client_secret: process.env.GOOGLE_CLIENT_SECRET || "", redirect_uri: `${appUrl()}/api/auth/google/callback`, grant_type: "authorization_code" }),
  });
  if (!tokenRes.ok) return NextResponse.redirect(new URL("/signin?error=google", appUrl()));
  const { access_token } = await tokenRes.json();
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${access_token}` } }).then((r) => r.json());
  if (!info.email || !info.email_verified) return NextResponse.redirect(new URL("/signin?error=google", appUrl()));
  const user = findOrCreateUser(info.email, info.name);
  await createSession(user.id);
  const next = safeNext(nextRaw);
  return NextResponse.redirect(new URL(user.onboarded ? next : `/onboarding?next=${encodeURIComponent(next)}`, appUrl()));
}
