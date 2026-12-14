import nodemailer from "nodemailer";
import { db, nowIso } from "./db";
import { appUrl } from "./auth";

let transport: ReturnType<typeof nodemailer.createTransport> | null | undefined;
function getTransport() {
  if (transport === undefined) transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
  return transport;
}

export function unsubscribeUrl(token: string, kind: string) {
  return `${appUrl()}/api/unsubscribe?token=${encodeURIComponent(token)}&kind=${encodeURIComponent(kind)}`;
}

/**
 * Send an email. Without SMTP configured, the email is written to the outbox table (Admin > Outbox)
 * and the server console, so flows can be tested locally.
 */
export async function sendEmail(opts: { to: string; kind: string; subject: string; text: string; unsubscribe?: string }) {
  const body = opts.unsubscribe ? `${opts.text}\n\n—\nUnsubscribe from these emails in one click: ${opts.unsubscribe}\nChange email settings: ${appUrl()}/profile` : opts.text;
  const t = getTransport();
  let status = "logged";
  if (t) {
    try {
      await t.sendMail({
        from: process.env.EMAIL_FROM || "no-reply@example.com", to: opts.to, subject: opts.subject, text: body,
        headers: opts.unsubscribe ? { "List-Unsubscribe": `<${opts.unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
      });
      status = "sent";
    } catch (e) {
      console.error("email failed", e);
      status = "failed";
    }
  } else {
    console.log(`\n[email:${opts.kind}] to=${opts.to}\nSubject: ${opts.subject}\n${body}\n`);
  }
  db.prepare("INSERT INTO email_outbox (to_email, kind, subject, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(opts.to, opts.kind, opts.subject, body, status, nowIso());
}
