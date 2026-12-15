import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { recordVisit } from "@/lib/visits";

// Client-side navigation doesn't re-render the root layout, so the app pings this once a day per tab.
export async function POST() {
  const user = await currentUser();
  if (user) recordVisit(user);
  return new NextResponse(null, { status: 204 });
}
