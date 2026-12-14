import { db } from "@/lib/db";

const COLS: Record<string, string> = { monthly: "email_monthly", weekly: "email_weekly", review: "email_review" };

function unsubscribe(req: Request) {
  const url = new URL(req.url);
  const col = COLS[url.searchParams.get("kind") || ""];
  const token = url.searchParams.get("token") || "";
  if (!col) return false;
  return db.prepare(`UPDATE users SET ${col} = 0 WHERE unsubscribe_token = ?`).run(token).changes > 0;
}
const page = (ok: boolean) => new Response(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:system-ui;max-width:480px;margin:48px auto;padding:0 16px">
<h1>${ok ? "You're unsubscribed" : "Link not valid"}</h1><p>${ok ? "You won't get this kind of email again. You can change email settings on your profile at any time." : "This unsubscribe link is invalid or expired. Change email settings on your profile."}</p><p><a href="/profile">Email settings</a></p>`, { headers: { "content-type": "text/html; charset=utf-8" } });

/** One-click unsubscribe (GET from the link, POST from mail clients via List-Unsubscribe-Post). */
export async function GET(req: Request) { return page(unsubscribe(req)); }
export async function POST(req: Request) { return page(unsubscribe(req)); }
