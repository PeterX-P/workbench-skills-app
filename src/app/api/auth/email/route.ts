import { NextResponse } from "next/server";
import { appUrl, createLoginToken, safeNext } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { APP_NAME } from "@/lib/constants";

export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const next = safeNext(String(form.get("next") || "/"));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.redirect(new URL(`/signin?error=email&next=${encodeURIComponent(next)}`, appUrl()), 303);
  const token = createLoginToken(email, next);
  const link = `${appUrl()}/api/auth/verify?token=${token}`;
  await sendEmail({ to: email, kind: "magic_link", subject: `Your ${APP_NAME} sign-in link`, text: `Sign in to ${APP_NAME}:\n${link}\n\nThis link works once and expires in 30 minutes. If you didn't ask for it, ignore this email.` });
  const devLink = !process.env.SMTP_URL && (process.env.NODE_ENV !== "production" || process.env.SHOW_DEV_LOGIN_LINK === "1") ? `&dev=${encodeURIComponent(link)}` : "";
  return NextResponse.redirect(new URL(`/signin?sent=1${devLink}`, appUrl()), 303);
}
