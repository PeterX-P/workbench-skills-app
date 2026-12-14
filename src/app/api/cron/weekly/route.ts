import { bad, json } from "@/lib/api";
import { cronAuthorized, sendWeeklyDigests } from "@/lib/cron";
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  return json({ sent: await sendWeeklyDigests() });
}
