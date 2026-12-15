import { NextResponse } from "next/server";
import { allowLoginRequest, appUrl, clientIp, createLoginToken, devLoginLinksEnabled, safeNext } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { APP_NAME } from "@/lib/constants";

export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const next = safeNext(String(form.get("next") || "/"));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.redirect(new URL(`/signin?error=email&next=${encodeURIComponent(next)}`, appUrl()), 303);
  if (!allowLoginRequest(email, clientIp(req))) return NextResponse.redirect(new URL(`/signin?error=rate&next=${encodeURIComponent(next)}`, appUrl()), 303);
  const token = createLoginToken(email, next);
  // The link opens a confirm page; only its button (a POST) signs in, so mail scanners that open links don't use it up.
  const link = `${appUrl()}/signin/confirm?token=${token}`;
  await sendEmail({ to: email, kind: "magic_link", subject: `Your ${APP_NAME} sign-in link`, text: `Sign in to ${APP_NAME}:\n${link}\n\nThis link works once and expires in 30 minutes. If you didn't ask for it, ignore this email.`, sensitive: true });
  const devLink = devLoginLinksEnabled() ? `&dev=${encodeURIComponent(link)}` : "";
  return NextResponse.redirect(new URL(`/signin?sent=1${devLink}`, appUrl()), 303);
}
