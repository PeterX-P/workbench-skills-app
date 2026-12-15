import { bad, json } from "@/lib/api";
import { cronAuthorized, sendReviewReminders } from "@/lib/cron";
import { sendQueuedEmails } from "@/lib/releases";

/** Hourly job: review reminders, plus a batch of queued emails (so no extra cron entry is needed). */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  const queue = await sendQueuedEmails();
  return json({ sent: await sendReviewReminders(), queue });
}
