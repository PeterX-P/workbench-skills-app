import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { appUrl, safeNext } from "@/lib/auth";

export async function GET(req: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.redirect(new URL("/signin?error=google", appUrl()));
  const state = crypto.randomBytes(16).toString("hex");
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  (await cookies()).set("oauth_state", `${state}|${next}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600, secure: process.env.NODE_ENV === "production" });
  const p = new URLSearchParams({ client_id: clientId, redirect_uri: `${appUrl()}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state, prompt: "select_account" });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${p}`);
}
