import { bad, json } from "@/lib/api";
import { cronAuthorized } from "@/lib/cron";
import { sendQueuedEmails } from "@/lib/releases";

/** Sends queued emails (e.g. the monthly refresh) in batches. Run hourly, or more often after a release. */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  return json(await sendQueuedEmails());
}
